(function(){
'use strict';

/* ─── WATERMARK LOGO (logos/logo.svg, for chart exports) ─── */
const WM_LOGO_SRC = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNTEyIiBoZWlnaHQ9IjUxMiIgdmlld0JveD0iMCAwIDY4MCA2ODAiIHJvbGU9ImltZyIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KICA8dGl0bGU+QXJjaGVkIEEgTG9nbzwvdGl0bGU+CiAgPGRlc2M+QSBzbGVlayB3aGl0ZSBsZXR0ZXIgQSB3aG9zZSBsZWdzIGZvbGxvdyB0aGUgY2lyY2xlIGN1cnZhdHVyZSwgc3Bhbm5pbmcgODAlIG9mIHRoZSBjaXJjbGUgaGVpZ2h0PC9kZXNjPgoKICA8Y2lyY2xlIGN4PSIzNDAiIGN5PSIzNDAiIHI9IjMwMCIgZmlsbD0iIzAwNTJjYyIvPgoKICA8IS0tIExlZnQgbGVnOiAxMTPCsCB0byAyNDXCsCBjbG9ja3dpc2Ugb24gcj0yNTAgLS0+CiAgPHBhdGggZD0iTSAyNDIsNTcwIEEgMjUwLDI1MCAwIDAgMSAyMzQsMTEzIiBmaWxsPSJub25lIiBzdHJva2U9IndoaXRlIiBzdHJva2Utd2lkdGg9IjQ2IiBzdHJva2UtbGluZWNhcD0iYnV0dCIvPgoKICA8IS0tIFRvcCBhcmNoOiAyNDXCsCB0byAyOTXCsCBjbG9ja3dpc2Ugb24gcj0yNTAgLS0+CiAgPHBhdGggZD0iTSAyMzQsMTEzIEEgMjUwLDI1MCAwIDAgMSA0NDYsMTEzIiBmaWxsPSJub25lIiBzdHJva2U9IndoaXRlIiBzdHJva2Utd2lkdGg9IjQ2IiBzdHJva2UtbGluZWNhcD0iYnV0dCIvPgoKICA8IS0tIFJpZ2h0IGxlZzogMjk1wrAgdG8gNjfCsCBjbG9ja3dpc2Ugb24gcj0yNTAgLS0+CiAgPHBhdGggZD0iTSA0NDYsMTEzIEEgMjUwLDI1MCAwIDAgMSA0MzgsNTcwIiBmaWxsPSJub25lIiBzdHJva2U9IndoaXRlIiBzdHJva2Utd2lkdGg9IjQ2IiBzdHJva2UtbGluZWNhcD0iYnV0dCIvPgoKICA8IS0tIENyb3NzYmFyIC0tPgogIDxsaW5lIHgxPSIxMTMiIHkxPSIzNTQiIHgyPSI1NjciIHkyPSIzNTQiIHN0cm9rZT0id2hpdGUiIHN0cm9rZS13aWR0aD0iNDIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgo8L3N2Zz4K';
const wmLogoImg = new Image();
wmLogoImg.src = WM_LOGO_SRC;

/* ─── CONSTANTS ─── */
// Asset-type badges: a dollar sign for ticker-backed assets, the "fx" formula
// glyph for custom (manual return) assets. Inherit colour via currentColor.
const SVG_TICKER='<svg class="tico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.2v17.6"/><path d="M16 7.4c0-2-1.8-3.2-4-3.2S8 5.4 8 7.5s1.8 3 4 3.4 4 1.4 4 3.5-1.8 3.4-4 3.4-4-1.2-4-3.2"/></svg>';
const SVG_CUSTOM='<svg class="tico" viewBox="0 0 24 24" fill="none"><text x="12" y="17.6" font-size="15.5" font-style="italic" font-weight="700" stroke="none" fill="currentColor" text-anchor="middle" font-family="Georgia,Cambria,&quot;Times New Roman&quot;,serif">fx</text></svg>';
/* Colours. Portfolios are options a reader weighs, and assets are the parts of
   one, so both take the neutral sequence (SharedPalette): blue, gold, teal,
   rose, then purple and a light blue. Red stays for direction: a price
   falling, a loss. Each keeps its slot, resolved in the current theme, until
   the reader picks a colour; a picked colour is kept in both themes. A slot
   that resolves to a colour an earlier slot already has is skipped. Cash is
   the theme's muted grey. */
const PALETTE_VARS = ['--line-a','--gold','--line-c','--line-d','--line-e','--line-f'];
const PALETTE_FALLBACK = ['#5A91E8','#B45309','#4A9E87','#C46A7E','#9B59B6','#0891b2'];
// The colours every portfolio and asset was given before the palette. A saved
// file or a cached session that carries one of these never picked it, so it
// opens on the palette instead of on red.
const LEGACY_COLOR_HEX = ['#3b82f6','#ef4444','#22c55e','#f59e0b','#a855f7','#06b6d4','#ec4899','#14b8a6'];
const WEEKDAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']; // 1..7
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; // 1..12
const DEFAULT_RANDOM_SEED = 25823952204;
const METHOD_LABEL = { 'towards-weight':'Towards Weight', 'constant-weight':'Constant Weight', 'constant-allocation':'Constant Allocation', 'dynamic-momentum':'Trend Following', 'rule-trigger':'Rule-Based Triggers' };
// Short description per method, shown in the collapsed Method summary (em-dash free).
const METHOD_DESC = {
  'towards-weight':'Top-ups only buy underweight assets to move toward target weights. Never sells; may stay below 100% invested.',
  'constant-weight':'Maintain target weights by buying underweight and selling overweight assets.',
  'constant-allocation':'Each top-up is split by the weights and used to buy. Weights apply to the contribution, not the whole portfolio.',
  'dynamic-momentum':'Each top-up is split by rank: assets are ranked by trailing return and the contribution is deployed by your per-rank weights (e.g. 50 / 30 / 20). Winners earn the top ranks, so the holding behind each rank changes with performance.',
  'rule-trigger':'Park top-ups in a reserve (cash or a holding asset) and deploy into each asset only when its own trigger fires: a % move from the period open, from a rolling previous top or from a rolling previous bottom, or a technical signal.'
};
// What "Target Weights" mean for each method (the same number is interpreted
// differently), shown as a dynamic helper under the Target Weights heading.
const WEIGHT_EXPLAIN = {
  'towards-weight':'Each asset’s target share of the portfolio. Top-ups buy whichever assets sit below target; nothing is sold.',
  'constant-weight':'Each asset’s target share of the portfolio, kept on target by buying underweight and selling overweight assets.',
  'constant-allocation':'How each top-up is split across assets. The weights apply to the contribution, not to the whole portfolio.',
  'dynamic-momentum':'How each top-up is split across ranks. The weights apply to the contribution, deployed to assets by their trailing-return rank.',
  'rule-trigger':'Each asset’s target share of the portfolio. When a trigger fires, the reserve is deployed to move that asset up to its target.'
};
// Default technical-trigger parameters for the Rule-Based method (mirrors the
// single-asset tool's tech defaults so SharedTA.buildTech behaves identically).
const TRIGGER_TECH_DEFAULTS = { fastMaType:'ema', fastMaLen:50, slowMaType:'sma', slowMaLen:200, rsiPeriod:14, rsiOversold:35, bbPeriod:20, bbStd:2, bbTrigger:'below', macdFast:12, macdSlow:26, macdSignal:9, macdHistThreshold:0, adxPeriod:14, adxThreshold:25 };
// Technical trigger types whose indicators can be overlaid on the Security Prices
// chart (the Rule-Based method's per-asset tech signals), shared with SharedTA.
const TECH_TRIGGER_TYPES = ['tech-ma-cross','tech-rsi','tech-bollinger','tech-macd-cross','tech-macd-hist','tech-adx'];
// Oscillator-style indicators each get their own grid stacked below the price
// chart, grouped by family so e.g. RSI (0-100) and MACD (near 0) never share a
// scale and squash each other. Mirrors the single-asset tool's OSC_GROUPS.
const OSC_GROUPS = {
  'tech-rsi':        {key:'rsi',  name:'RSI'},
  'tech-macd-cross': {key:'macd', name:'MACD'},
  'tech-macd-hist':  {key:'macd', name:'MACD'},
  'tech-adx':        {key:'adx',  name:'ADX'}
};
// MACD histogram bar colours: saturated while a bar grows away from zero, faded
// while it shrinks back toward it (green above zero, red below).
// (The up and down shades come from upDownColors(), so they follow the theme.)
// Candlestick body/wick colours (up = close ≥ open, down = close < open).
// `ref` picks what a Price % move is measured against: the opening price of a calendar
// bucket ('period'), or a rolling previous top or bottom.
//
// The calendar anchors and every technical trigger carry a firing bucket, `period`
// (monthly/weekly): at most one deploy per bucket, and the window the End-of-period
// fallback closes. The top/bottom anchors carry no bucket. Their brake is `lookback`,
// the number of bars the anchor spans: a rolling extreme follows the price, so a
// sustained fall drags the previous top down with it until the move no longer clears
// the threshold and the trigger goes quiet on its own. An anchor taken over the whole
// loaded range never resets, and that is what needs a bucket to hold it back.
const DEFAULT_TRIGGER_LOOKBACK = 60;
function makeDefaultTrigger(){ return { type:'pct', direction:'drop', pct:10, ref:'period', period:'monthly', eom:true, lookback:DEFAULT_TRIGGER_LOOKBACK, tech:Object.assign({}, TRIGGER_TECH_DEFAULTS) }; }
// Reference anchor of a Price % move trigger. A `ref` that is missing or unrecognised
// reads as the period open.
function trigRef(tr){ return (tr && (tr.ref==='top' || tr.ref==='bottom')) ? tr.ref : 'period'; }
// Bars a rolling top/bottom anchor spans, the window ending on the bar before the day
// under test. A `lookback` that is missing or below one bar reads as the 60-bar window
// the form offers. buildAssetTriggerSignals spells this same coercion out inline so it
// stays self-contained, which is what lets the audit harness lift it straight off the page.
function trigLookback(tr){ const v=parseInt(tr && tr.lookback, 10); return (isNaN(v) || v<1) ? DEFAULT_TRIGGER_LOOKBACK : v; }
// Whether a trigger is capped at one deploy per calendar bucket. Every kind is except a
// Price % move read against a rolling top/bottom anchor: its lookback window is the brake,
// so neither the Frequency control nor the End-of-period fallback has anything to act on.
function trigBuckets(tr){ const t=tr&&tr.type; return !((!t || t==='pct') && trigRef(tr)!=='period'); }
// Tickers are pooled and fetched once over a wide window so later date-range
// tweaks reuse the cache instead of hitting the Worker again.
const POOL_FETCH_START = '1990-01-01';
// Shared with the single-asset tool (same origin, same key) so prices cached on
// one page are reused on the other. Bumped to v2 when the shared format landed.
const CACHE_STORAGE_KEY = 'dca_priceCache_v2';

/* ─── STATE ─── */
// Each portfolio is an independent strategy: its own assets, weights, top-ups,
// risk-free account and rebalancing. They are simulated on a shared date axis
// and compared against each other.
let portfolios = [];             // see makePortfolio() for shape
let portfolioIdCounter = 0;
let activePortfolioId = null;    // the portfolio currently being edited in the sidebar

let simResults = [];             // [{id,name,colorHex,rows,method,assets:[{id,name,colorHex,weight,px,trigger}]}]
let commonDates = [];            // shared date axis for the last run
let valueChart = null, compChart = null, priceChart = null;
let currentCurrencySymbol = '$';   // how an amount is written: the base currency's prefix
// Base currency (../money.js): what every amount is in, and every price is
// converted into. A ticker's own currency comes from the price data, its
// exchange suffix, or the reader's pick in the loaded assets (quoteOverrides).
const DEFAULT_BASE = 'USD';
let baseCurrency = DEFAULT_BASE;
let quoteOverrides = {};
// Adjust for Inflation: every figure in the money of the run's first day, by
// the CPI of inflationArea ('auto' follows the base). The portfolios are
// simulated in nominal money (simRaw); simResults is what the board reads.
let showReal = false;
let inflationArea = 'auto';
let simRaw = [];
let currentRandomSeed = DEFAULT_RANDOM_SEED;
// Settings > Trade at: where a decision fills (see SharedTA.execPlan). Next
// day's open by default: review in the evening, place the order next morning.
const DEFAULT_EXEC_TIMING = 'next-open';
let currentExecTiming = DEFAULT_EXEC_TIMING;
let showTopups = true;
let showAdvanced = false;        // Final Summary: reveal Sharpe/Sortino/CAGR rows
let compViewMode = 'dollar';     // 'dollar' = absolute value · 'percent' = % of portfolio
// One selector in the Detailed Breakdown header drives all three subsections
// (Security Prices, Composition Over Time, Breakdown Table) for one portfolio.
let activeDetailId = null;       // which portfolio the Detailed Breakdown shows
let valueDsPairs = [];           // [{value, topup}] dataset indices per portfolio (value chart)
let hiddenPf = new Set();        // portfolio indices whose value line is hidden via the legend
let trigCollapsed = new Set();   // asset ids whose Deploy Trigger config form is collapsed

// Security-prices chart view state. Each asset of the selected portfolio is an
// independent series; the chart shows actual prices when one is visible and
// normalises to base 100 when two or more are compared. Candlestick mode always
// shows actual OHLC. Buy-date markers and technical overlays are opt-in toggles.
let showCandles = false;
let showBuyDates = false;
let showTechIndicators = false;
let priceHidden = new Set();     // asset indices currently hidden in the price chart
let priceSeriesKey = '';         // last (portfolio + asset set) signature → reset hidden default on change

let priceCache = {};

// Optimise mode (see OPTIMISE below): the settings swept on the active portfolio,
// and the sweep on the board (null while the board shows a comparison).
let optVars = [];                // [{key, start, end, steps, slack, pick}], at most two
let optResult = null;
let optPick = [0, 0];            // which tested values the Detailed Breakdown shows
let optPickWanted = null;        // a saved file's pick, applied once its sweep has run
let optAutoWanted = -1;          // a saved file's picker on Auto, started once its sweep has run
let optAbort = false;            // Cancel pressed while a sweep is running

/* ─── HELPERS ─── */
const $ = id => document.getElementById(id);
function cssVar(n){ return getComputedStyle(document.body).getPropertyValue(n).trim(); }
// Apply an alpha to a hex/rgb colour for faded technical-indicator overlays.
function withAlpha(c,a){
  if(!c) return c;
  if(c[0]==='#'){
    let h=c.slice(1); if(h.length===3) h=h.split('').map(x=>x+x).join('');
    const n=parseInt(h,16); return `rgba(${(n>>16)&255},${(n>>8)&255},${n&255},${a})`;
  }
  if(c.indexOf('rgb')===0) return c.replace(/rgba?\(([^)]+)\)/,(_,inner)=>{ const p=inner.split(',').slice(0,3).map(s=>s.trim()); return `rgba(${p.join(',')},${a})`; });
  return c;
}
function isHexColor(v){ return typeof v==='string' && /^#[0-9a-fA-F]{6}$/.test(v); }
function paletteColors(){
  const seen={}, out=[];
  PALETTE_VARS.forEach((v,k)=>{ const c=cssVar(v)||PALETTE_FALLBACK[k]; const key=c.toLowerCase(); if(!seen[key]){ seen[key]=1; out.push(c); } });
  return out;
}
function slotColor(slot){ const l=paletteColors(), n=l.length; return l[(((slot|0)%n)+n)%n]; }
// A colour a reader actually picked, or null for "follow the palette".
function pickedColor(hex){ return isHexColor(hex) && !LEGACY_COLOR_HEX.includes(hex.toLowerCase()) ? hex : null; }
// Everything that draws or labels a portfolio or an asset asks here, so a tab,
// a line, a band, a pie slice and a tile can never disagree.
function pfColor(p){ return p && isHexColor(p.colorHex) ? p.colorHex : slotColor(p ? p.colorSlot : 0); }
function assetColor(a){ return a && isHexColor(a.colorHex) ? a.colorHex : slotColor(a ? a.colorSlot : 0); }
// An asset's dot is its colour picker, wherever the asset is listed. One delegated
// listener (wireAssetDots) handles every copy of it.
function assetDotHtml(a){ return `<input type="color" class="color-dot" data-dot-aid="${a.id}" data-no-stale value="${assetColor(a)}" title="Pick colour" aria-label="Pick colour for ${escapeHtml(a.name)}"/>`; }
function cashColor(){ return cssVar('--muted')||'#94a3b8'; }
// Up and down: the site's green and red, read from the theme, for candlesticks
// and the MACD histogram alike.
function upDownColors(){ return { up: cssVar('--line-c')||'#2E8B57', down: cssVar('--line-b')||'#E63939' }; }
// MACD histogram bar colours, TradingView-style: saturated while the bar grows
// away from zero, faded while it shrinks back toward it.
function macdHistColors(values){
  const ud=upDownColors();
  const C={ upStrong:ud.up, upFaint:withAlpha(ud.up,0.42), downStrong:ud.down, downFaint:withAlpha(ud.down,0.42) };
  return values.map((v,i)=>{
    if(v==null) return 'transparent';
    const prev=i>0?values[i-1]:null;
    const grow=prev==null?true:Math.abs(v)>=Math.abs(prev);
    return v>=0 ? (grow?C.upStrong:C.upFaint) : (grow?C.downStrong:C.downFaint);
  });
}
function showStatus(el, msg, type){ if(!el) return; el.className='status-bar status-'+type; el.innerHTML=(type==='loading'?'<span class="spinner"></span>':'')+msg; }
function hideStatus(el){ if(!el) return; el.className='status-bar'; el.textContent=''; }

/* ── The Simulate gate ──────────────────────────────────────────────────────
   A run fetches price history and walks every portfolio day by day, rebalancing
   as it goes, so it is far too much work to repeat on a keystroke: the form does
   not run the engine, ▶ Simulate does. That only works if the page is honest
   about it. The moment an input changes, the board below steps back and the
   button steps forward, so nobody reads a comparison that no longer belongs to
   the numbers on screen. Nothing is marked before the first run, because there
   is no answer to doubt yet.

   Out of date is a comparison, not a memory of an edit: the inputs on the form
   against the ones the board was run on, so an input put back to what it was
   brings the answer back with it. ▶ Simulate is on only while it has something
   to run, and Download Report only while the board answers the form. */
let stale=false;
let ranInputs=null, ranData='', ranSweep=null;   // what the board was run on: the inputs, their prices, and the sweep if it was one
let ranShort=false;                              // an asset was left out for want of prices: worth another try
let report=null;                                 // Download Report (ToolReport), attached at init
// What one portfolio's answer rests on. A setting its method does not read is left out.
function portfolioKey(p){
  const r=p.rebal, m=r.method, held=m==='rule-trigger' && r.reserveMode==='asset', n=v=>Number(v)||0;
  const sched=q=>[q.period].concat(q.period==='monthly' ? [q.daysOfMonth] : q.period==='quarterly' ? [q.quarterStart, q.dayOfMonth] :
    q.period==='yearly' ? [q.month, q.dayOfMonth] : [q.weekdays, q.period==='fortnightly' ? q.weekParity : 0]);
  const trig=t=>t.type==='at-topup' ? 0 : [t.type].concat(String(t.type).startsWith('tech-') ? [t.tech, t.period, !!t.eom] :
    [t.direction, t.pct, trigRef(t)], trigRef(t)==='period' ? [t.period, !!t.eom] : [trigLookback(t)]);
  return [n(p.topup.amount), n(p.topup.yearlyIncrease), sched(p.topupSched), p.rf.mode==='ticker' ? String(p.rf.ticker||'').toUpperCase() : n(p.rf.rate),
    m, n(r.buyFee), m==='constant-weight' || held ? n(r.sellFee) : 0, m==='constant-weight' && r.cwTiming==='schedule' ? sched(p.rebalSched) : 0,
    m==='dynamic-momentum' ? [n(r.lookbackMonths)||6, r.rankWeights] : 0,
    // Their order is the stacking order of the chart, not part of the answer.
    p.assets.map(a=>JSON.stringify([a.type==='ticker' ? String(a.ticker||'').toUpperCase() : [a.name, n(a.returnPct), n(a.stdPct)],
      m==='dynamic-momentum' ? 0 : n(a.weight), m!=='rule-trigger' ? 0 : held && a.id===r.reserveAssetId ? 'reserve' : trig(a.trigger||makeDefaultTrigger())])).sort()];
}
function inputsKey(pfs){
  return JSON.stringify([$('startDate').value, $('endDate').value, baseCurrency, currentExecTiming,
    pfs.some(p=>p.assets.some(a=>a.type==='custom')) ? currentRandomSeed : 0, pfs.map(portfolioKey)]);
}
// The prices behind them, which a refresh, a removed ticker or another currency changes.
function dataKey(pfs){
  const tks=pfs.flatMap(p=>p.assets.filter(a=>a.type==='ticker').map(a=>a.ticker).concat(p.rf.mode==='ticker' ? [p.rf.ticker] : []));
  return JSON.stringify(tks.map(t=>{
    const c=getCachedPriceSlice(t, $('startDate').value, $('endDate').value);
    return c ? [quoteOf(String(t).toUpperCase()), c.dates.length, c.dates[0], c.prices[0], c.prices[c.prices.length-1]] : 0;
  }));
}
// A sweep also rests on the values it ran, the slack that took up a weight's change, and the money its figures were worked out in.
function sweepKey(){
  const p=getActive();
  return optVars.length && p ? JSON.stringify([p.id, optVars.map(v=>[v.key, v.slack]), optPlan(p).values, showReal ? inflationAreaNow() : '']) : null;
}
function boardMoved(){
  if(ranInputs===null) return true;
  const pfs=ranSweep===null ? portfolios : [getActive()].filter(Boolean);
  return inputsKey(pfs)!==ranInputs || dataKey(pfs)!==ranData || (ranSweep!==null && sweepKey()!==ranSweep);
}
// A comparison on the board still answers the form when a setting is picked to sweep, but the sweep has yet to run.
function runWanted(){ return boardMoved() || ranShort || (ranSweep===null && optVars.length>0); }
/* An edit was made. ▶ Simulate comes on at once, and whether the board is out
   of date is settled when the field's own handlers have run. */
function markStale(){
  const b=$('simBtn'); if(b && b.dataset.running!=='1') b.disabled=false;
  queueMicrotask(settleStale); setTimeout(settleStale, 0);
}
function settleStale(){
  if(simResults.length && boardMoved()) dimBoard(); else markFresh();
  updateSimBtnState();
}
function dimBoard(){
  if(stale) return;
  stale=true;
  document.body.classList.add('is-stale');
  const b=$('simBtn'); if(b) b.classList.add('needs-run');
  renderStaleNote();
}
function markFresh(){
  if(!stale) return;
  stale=false;
  document.body.classList.remove('is-stale');
  const b=$('simBtn'); if(b) b.classList.remove('needs-run');
  renderStaleNote();
}

// A portfolio's name and colour are labels, not assumptions, so editing one
// redraws the board in place rather than sending it out of date.
function refreshResultLabels(){
  if(!simResults.length) return;
  updateValueChart(); updatePriceChart(); updateCompChart(); updateSummary(); updateTable();
}
function showWarning(msg){ const w=$('mainWarning'); w.textContent=msg; w.style.display='block'; }
function hideWarning(){ const w=$('mainWarning'); w.style.display='none'; }
// " (USD)" after an axis or a note; in the first day's money, the money it is in.
function symInBrackets(){ return ' ('+moneyUnit()+')'; }
function moneyUnit(){
  const d=simResults.length && simResults[0].real ? simResults[0].rows[0]?.date : '';
  return d ? baseCurrency+' at '+monthLabel(d)+' prices' : baseCurrency;
}
// The money a run starting on firstDate is read in, as it would be drawn now.
function moneyUnitAt(firstDate){
  return showReal && firstDate && DcaMoney.hasCpi(inflationAreaNow()) ? baseCurrency+' at '+monthLabel(firstDate)+' prices' : baseCurrency;
}
function monthLabel(iso){ const m=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; return m[+iso.slice(5,7)-1]+' '+iso.slice(0,4); }
function sanitizeSeed(v){ const n=Number(v); return Number.isFinite(n)?Math.floor(Math.abs(n)):DEFAULT_RANDOM_SEED; }

// Wire a standardised number/money input (the shared affix-input design):
// live thousands-grouping while typing, re-format on blur, and push the parsed
// numeric value to `onVal` on every change. `opts` mirrors SharedFmt options
// ({maxDecimals, allowNegative}).
function wireMoneyField(el, opts, onVal){
  if(!el) return;
  const o = Object.assign({maxDecimals:0}, opts||{});
  el.addEventListener('input',()=>{ SharedFmt.liveFormat(el,o); onVal(SharedFmt.parseFormatted(el.value)); });
  el.addEventListener('blur',()=>{ SharedFmt.liveFormat(el,o); });
}
function fmtMoneyVal(v,neg){ return SharedFmt.formatThousands(v==null?0:v,{maxDecimals:2,allowNegative:!!neg}); }

const fmt = {
  currency(v, compact=false){
    const sym=currentCurrencySymbol;
    const n=Number(v||0), abs=Math.abs(n), sign=n<0?'−':'';
    if(compact&&abs>=1e9) return sign+sym+(abs/1e9).toFixed(2)+'b';
    if(compact&&abs>=1e6) return sign+sym+(abs/1e6).toFixed(2)+'m';
    if(compact&&abs>=1e3) return sign+sym+(abs/1e3).toFixed(0)+'k';
    return sign+sym+Math.round(abs).toLocaleString('en-US');
  },
  // Always a fraction: 1.5 is 150%. Guessing fraction-or-percent from the size
  // printed any ROI above 100% as 1.50%.
  pct(v,d=2){ return (Number(v||0)*100).toFixed(d)+'%'; },
  num(v,d=0){ return Number(v||0).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}); },
};

/* ─── ADVANCED METRICS ───
   Risk/return statistics shown in the Final Summary when "Advanced metrics" is on.
   - Daily portfolio returns are time-weighted: each day's top-up is removed so the
     return reflects market performance, not the timing of contributions.
   - Sharpe / Sortino use each portfolio's own risk-free rate (fixed rate or rf
     ticker) as the daily excess-return baseline.
   - CAGR (TWR) annualises the geometric time-weighted return.
   - CAGR (MWR) is the annualised IRR of actual top-ups → final value. */
const TRADING_DAYS = 252;
function statMean(a){ return a.length ? a.reduce((s,x)=>s+x,0)/a.length : 0; }
function statStdev(a){ if(a.length<2) return 0; const m=statMean(a); return Math.sqrt(a.reduce((s,x)=>s+(x-m)*(x-m),0)/(a.length-1)); }
function downsideDev(a,mar=0){ if(!a.length) return 0; const d=a.map(x=>Math.min(0,x-mar)); return Math.sqrt(d.reduce((s,x)=>s+x*x,0)/a.length); }
// Annualised IRR (money-weighted return) of dated cash flows via bisection.
// flows: [{date:Date, amount}] - negative = invested, positive = received.
function xirr(flows){
  if(flows.length<2) return null;
  // An IRR only exists when money actually goes out and comes back (a set of
  // all-zero flows, e.g. a top-up of 0, otherwise bisects to a nonsense rate).
  if(!flows.some(f=>f.amount<0) || !flows.some(f=>f.amount>0)) return null;
  const t0=flows[0].date;
  const yr=d=>(d-t0)/(365.25*86400000);
  const npv=rate=>flows.reduce((s,f)=>s+f.amount/Math.pow(1+rate,yr(f.date)),0);
  let lo=-0.9999, hi=10, flo=npv(lo), fhi=npv(hi);
  if(!isFinite(flo)||!isFinite(fhi)||flo*fhi>0) return null;
  for(let k=0;k<200;k++){
    const mid=(lo+hi)/2, fm=npv(mid);
    if(Math.abs(fm)<1e-7) return mid;
    if(flo*fm<0){ hi=mid; } else { lo=mid; flo=fm; }
  }
  return (lo+hi)/2;
}
// Daily time-weighted returns of a portfolio, removing each day's top-up.
function portfolioReturns(rows){
  const r=[];
  for(let i=1;i<rows.length;i++){
    const prev=rows[i-1].total;
    const flow=rows[i].cumTopup-rows[i-1].cumTopup; // contribution added this day
    r.push(prev>0 ? (rows[i].total-flow)/prev-1 : 0);
  }
  return r;
}
// Daily risk-free returns for a portfolio (rf ticker series or fixed annual rate).
// In the first day's money (Adjust for Inflation) the ticker's prices are
// already deflated; a fixed rate loses each day's inflation here, as the
// returns it is set against do.
function rfReturns(res, len){
  if(res.rfPx){
    const r=[];
    for(let i=1;i<res.rfPx.length;i++){ const p0=res.rfPx[i-1],p1=res.rfPx[i]; r.push(p0>0?p1/p0-1:0); }
    return r;
  }
  const d=Math.pow(1+(res.rfRate||0)/100, 1/TRADING_DAYS)-1;
  const D=res.defl;
  if(D && D.length>=len+1) return Array.from({length:len}, (_,i)=>(1+d)*D[i+1]/D[i]-1);
  return new Array(len).fill(d);
}
function computeMetrics(res){
  // A denominator this small means the series has no measurable variation, so the
  // ratio is meaningless (floating-point noise would print a number in the
  // trillions). Show "-" instead.
  const MIN_DEV = 1e-9;
  const rows=res.rows;
  // Everything time-weighted is anchored to the first day the portfolio holds
  // value: days before the first top-up earn nothing and must not dilute the
  // growth window or the annualisation window. Matches the single-asset tool.
  const start=rows.findIndex(r=>r.total>0);
  const held=start>=0 ? rows.slice(start) : [];
  const rets=portfolioReturns(held);
  // rfReturns is built over the whole axis, so index it with the same offset.
  const rf=rfReturns(res, Math.max(0, rows.length-1));
  const off=start>0 ? start : 0;
  const exc=rets.map((r,i)=>r-(rf[off+i]||0));
  const sd=statStdev(rets), dd=downsideDev(exc,0);
  const sharpe = sd>MIN_DEV ? statMean(exc)/sd*Math.sqrt(TRADING_DAYS) : null;
  const sortino= dd>MIN_DEV ? statMean(exc)/dd*Math.sqrt(TRADING_DAYS) : null;
  const years=held.length ? (parseDate(held[held.length-1].date)-parseDate(held[0].date))/(365.25*86400000) : 0;
  const growth=rets.reduce((g,r)=>g*(1+r),1);
  // Under a month held, a yearly rate is noise blown up (a 10% two-day move reads
  // as trillions of percent), so the CAGRs show " - " instead.
  const longEnough = years>=30/365.25;
  const cagrTwr = (longEnough && growth>0) ? Math.pow(growth,1/years)-1 : null;
  // Money-weighted: each top-up is an outflow on its date, final value an inflow.
  const flows=[];
  for(let i=0;i<rows.length;i++){
    const flow=rows[i].cumTopup-(i>0?rows[i-1].cumTopup:0);
    if(flow>0) flows.push({date:parseDate(rows[i].date), amount:-flow});
  }
  const last=rows[rows.length-1];
  if(flows.length && last.total>0) flows.push({date:parseDate(last.date), amount:last.total});
  const cagrMwr = longEnough ? xirr(flows) : null;
  return {sharpe, sortino, cagrTwr, cagrMwr};
}
const fmtRatio  = v => (v==null||!isFinite(v)) ? ' - ' : v.toFixed(2);
// Takes a fraction, like fmt.pct; null or non-finite reads as ' - '.
const fmtMetPct = v => (v==null||!isFinite(v)) ? ' - ' : (v*100).toFixed(2)+'%';
// Hover explanations for each advanced metric (avoid double quotes - used in data-tip).
const METRIC_TIPS = {
  sharpe:  '<strong>Sharpe:</strong> return above the risk-free rate, divided by how much the returns bounce around. Each portfolio uses its own rate. Higher is better.',
  sortino: '<strong>Sortino:</strong> Sharpe counting downside only, so upside swings are not treated as risk.',
  twr:     '<strong>CAGR (TWR):</strong> compound annual growth of the portfolio itself, each day measured net of that day’s top-up, ignoring when you paid in.',
  mwr:     '<strong>CAGR (MWR):</strong> compound annual growth of your own money, the IRR of your real top-ups against the final portfolio value.',
};
const metricCell = (label,val,tip)=>`<div><span data-tip="${tip}" style="color:var(--muted);cursor:help;border-bottom:1px dotted var(--border)">${label}</span> <b>${val}</b></div>`;

/* ─── DATE UTILS ─── */
function parseDate(s){ const [y,m,d]=s.split('-'); return new Date(+y,+m-1,+d); }
function isoDate(d){ return d.toISOString().slice(0,10); }
// Same week bucket as the main page (shared.js): a week is keyed by its Sunday, so the week holding 1 January stays one week.
function weekKey(d){ return SharedTA.periodKey(d,'weekly'); }

/* ─── RNG + GBM (seeded, deterministic custom assets) ─── */
function createSeededRng(seed){
  let state=seed>>>0; if(state===0) state=0x6d2b79f5;
  return function(){
    state|=0; state=(state+0x6D2B79F5)|0;
    let t=Math.imul(state^state>>>15,1|state);
    t^=t+Math.imul(t^t>>>7,61|t);
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
function deriveSeed(baseSeed, key=''){
  let h=(sanitizeSeed(baseSeed)>>>0)||0x811c9dc5;
  for(let i=0;i<key.length;i++){ h^=key.charCodeAt(i); h=Math.imul(h,16777619)>>>0; }
  return h>>>0;
}
function generateGBMPrices(startDate, endDate, annualReturn, annualStd, startPrice=100, randomFn=Math.random){
  const dates=[], prices=[];
  let d=new Date(startDate); const end=new Date(endDate);
  let price=startPrice; const dt=1/252, mu=annualReturn/100, sigma=annualStd/100;
  while(d<=end){
    // isoDate() emits the UTC calendar date, so the weekend filter and the day
    // step must be UTC too — otherwise users west of UTC drop Mondays and gain
    // Saturday-dated points (the date axis would depend on the local timezone).
    const dow=d.getUTCDay();
    if(dow!==0&&dow!==6){
      dates.push(isoDate(d)); prices.push(price);
      const z=(randomFn()*2-1)+(randomFn()*2-1)+(randomFn()*2-1);
      price=price*Math.exp((mu-0.5*sigma*sigma)*dt+sigma*Math.sqrt(dt)*z);
    }
    d=new Date(d.getTime()+86400000);
  }
  // Intraday O/H/L drawn exactly as the single-asset tool draws them, from the
  // same generator after the closes, so one seed gives one set of candles on
  // both pages and the close path is untouched.
  const opens=[], highs=[], lows=[];
  const idv=sigma*Math.sqrt(dt);
  for(let i=0;i<prices.length;i++){
    const c=prices[i];
    const open=i===0?c:prices[i-1];
    const hi=Math.max(open,c)*(1+Math.abs(randomFn())*idv*0.8);
    const lo=Math.min(open,c)*(1-Math.abs(randomFn())*idv*0.8);
    opens.push(open); highs.push(hi); lows.push(Math.max(1e-6,lo));
  }
  return {dates, prices, opens, highs, lows};
}

function getCachedPriceSlice(ticker, startDate, endDate){
  const tk=String(ticker||'').trim().toUpperCase();
  const e=priceCache[tk]; if(!e) return null;
  const si=e.dates.findIndex(d=>d>=startDate);
  const ei=e.dates.findLastIndex(d=>d<=endDate);
  if(si<0||ei<0||si>ei) return null;
  const out={dates:e.dates.slice(si,ei+1), prices:e.prices.slice(si,ei+1)};
  if(e.opens && e.highs && e.lows){ out.opens=e.opens.slice(si,ei+1); out.highs=e.highs.slice(si,ei+1); out.lows=e.lows.slice(si,ei+1); }
  return out;
}
function isTickerRangeCovered(ticker, startDate, endDate){
  const tk=String(ticker||'').trim().toUpperCase();
  const e=priceCache[tk];
  return !!(e && e.coverageStart<=startDate && e.coverageEnd>=endDate);
}

/* ─── PERSISTENT CACHE ─── */
function persistPriceCache(){
  try { localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify({savedAt:Date.now(), cache:priceCache})); }
  catch(_){ /* quota / private mode - caching is best-effort */ }
}
function loadPersistedCache(){
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if(!raw) return;
    const parsed = JSON.parse(raw);
    if(parsed && parsed.cache && typeof parsed.cache==='object') priceCache = parsed.cache;
  } catch(_){ /* ignore corrupt cache */ }
}

/* ─── SIMULATED ASSET POOL ──────────────────────────────────────────────────────
   Custom (synthetic) assets are defined in the Data tab, alongside the real ticker
   pool. Each entry is {name, returnPct, stdPct}; portfolios then just pick one from
   a dropdown. Persisted (and shared with the single-asset tool) so it survives
   reloads. */
const SIM_POOL_KEY = 'dca_simPool_v1';
let simPool = [];
function escapeHtml(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
let persist=null; // mini cache handle (assigned at init)
function persistSimPool(){ try { localStorage.setItem(SIM_POOL_KEY, JSON.stringify(simPool)); } catch(_){} if(persist) persist.schedule(); }
function loadPersistedSimPool(){
  try { const raw=localStorage.getItem(SIM_POOL_KEY); if(raw){ const a=JSON.parse(raw); if(Array.isArray(a)) simPool=a.filter(x=>x&&x.name); } } catch(_){}
}
function findSim(name){ return simPool.find(s=>s.name===name) || null; }
function addSimAsset(name, returnPct, stdPct){
  name=String(name||'').trim();
  if(!name) return {error:'Enter a name for the simulated asset.'};
  if(findSim(name)) return {error:'A simulated asset named "'+name+'" already exists.'};
  simPool.push({name, returnPct:Number(returnPct)||0, stdPct:Math.max(0,Number(stdPct)||0)});
  persistSimPool();
  return {ok:true};
}
function removeSimAsset(name){ simPool=simPool.filter(s=>s.name!==name); persistSimPool(); }
function ensureSimEntry(name, returnPct, stdPct){
  if(!name) return;
  if(!findSim(name)){ simPool.push({name, returnPct:Number(returnPct)||0, stdPct:Math.max(0,Number(stdPct)||0)}); persistSimPool(); }
}

/* ─── TICKER POOL (load everything up front, in one request) ─── */
function loadedTickers(){ return Object.keys(priceCache).sort(); }

// Merges freshly-fetched dates into any existing history (so an incremental
// tail/front fetch never discards cached data) and widens the coverage window.
function storeBatchResult(tk, r, fetchStart, fetchEnd){
  if(!(r && !r.error && r.dates && r.dates.length)) return false;
  // A cached series dated on a different basis (see `basis` in the Worker) is
  // replaced, never merged: stitching the two would duplicate or shift days.
  const prev = (priceCache[tk] && priceCache[tk].basis === r.basis) ? priceCache[tk] : null;
  let dates = r.dates, prices = r.prices;
  // The cache is shared with the single-asset tool, which draws real candles from
  // these OHLC arrays, so they are carried through rather than dropped on write.
  let opens = r.opens, highs = r.highs, lows = r.lows;
  const name = r.name || (priceCache[tk] && priceCache[tk].name) || '';
  // The currency the series is quoted in (newer Worker deployments), kept across refreshes.
  const currency = DcaMoney.cleanQuote(r.currency) || (priceCache[tk] && priceCache[tk].currency) || '';
  if(prev && prev.dates && prev.dates.length && window.SharedYF && SharedYF.mergeSeries){
    const m = SharedYF.mergeSeries(
      {dates:prev.dates, prices:prev.prices, opens:prev.opens, highs:prev.highs, lows:prev.lows},
      {dates:r.dates,    prices:r.prices,    opens:r.opens,    highs:r.highs,    lows:r.lows});
    dates = m.dates; prices = m.prices; opens = m.opens; highs = m.highs; lows = m.lows;
  }
  priceCache[tk]={
    dates, prices,
    ...(opens && highs && lows ? {opens, highs, lows} : {}),
    cachedStart: dates[0], cachedEnd: dates[dates.length-1],
    coverageStart: prev ? minIso(prev.coverageStart, fetchStart) : fetchStart,
    coverageEnd: prev ? maxIso(prev.coverageEnd, fetchEnd) : fetchEnd,
    source:r.source, kind:r.kind, basis:r.basis,
    // The security's full name (newer Worker deployments), kept across refreshes.
    ...(name ? {name} : {}),
    ...(currency ? {currency} : {})
  };
  return true;
}
function minIso(a, b){ return (a && a < b) ? a : b; }
function maxIso(a, b){ return (a && a > b) ? a : b; }

function loadBtnLabel(){ return loadedTickers().length ? '⤓ Load additional tickers' : '⤓ Load tickers'; }
function updateLoadBtnLabel(){ const b=$('loadTickersBtn'); if(b && !b.disabled) b.innerHTML=loadBtnLabel(); }

// The filter shows once the pool holds more assets than this.
const POOL_FILTER_AT=8;
function renderPoolChips(){
  const box=$('poolChips'); if(!box) return;
  const tks=loadedTickers();
  const wrap=$('poolChipsWrap');
  if(!tks.length && !simPool.length){ box.innerHTML=''; if(wrap) wrap.style.display='none'; updateLoadBtnLabel(); return; }
  if(wrap) wrap.style.display='';
  // data-q is what the filter matches: the ticker and its full name.
  let html=tks.map(tk=>{
    const e=priceCache[tk];
    const warn=(e && e.kind==='stock' && e.source==='stooq');
    const nm=tickerName(tk);
    const range=(e && e.dates && e.dates.length)?e.dates[0]+' to '+e.dates[e.dates.length-1]:'';
    return `<li class="pool-row${warn?' pool-row-warn':''}"${warn?' title="Loaded from Stooq (unadjusted for splits/dividends)"':''} data-q="${escapeHtml((tk+' '+nm).toLowerCase())}"><span class="pool-tk">${tk}${warn?' ⚠️':''}</span><span class="pool-info"><span class="pool-nm">${escapeHtml(nm||tk)}</span><span class="pool-range">${range}</span></span><select class="pool-ccy" data-tk="${tk}" data-no-persist aria-label="Currency ${tk} trades in" title="The currency ${tk} trades in. Its prices are converted from it into your base currency.">${DcaMoney.quoteOptions(quoteOf(tk))}</select>${SharedIcon.button('trash', 'Remove '+tk, 'sm pool-chip-del', `data-tk="${tk}"`)}</li>`;
  }).join('');
  html+=simPool.map(s=>{
    const nm=escapeHtml(s.name);
    return `<li class="pool-row pool-row-sim" data-q="${escapeHtml(('simulated '+s.name).toLowerCase())}"><span class="pool-tk">ƒ sim</span><span class="pool-info"><span class="pool-nm">${nm}</span><span class="pool-range">return ${s.returnPct}% · std ${s.stdPct}%</span></span>${SharedIcon.button('trash', 'Remove '+s.name, 'sm pool-chip-del', `data-sim="${nm}"`)}</li>`;
  }).join('');
  box.innerHTML=html;
  box.querySelectorAll('.pool-chip-del[data-tk]').forEach(b=>b.addEventListener('click', ()=>removeFromPool(b.dataset.tk)));
  // A currency picked here travels with the plan (quoteCurrency) and changes the run.
  box.querySelectorAll('.pool-ccy').forEach(sel=>sel.addEventListener('change', ()=>{
    setQuoteOverride(sel.dataset.tk, sel.value);
    if(persist) persist.schedule();
    renderAssumptions();
  }));
  box.querySelectorAll('.pool-chip-del[data-sim]').forEach(b=>b.addEventListener('click', ()=>{ removeSimAsset(b.dataset.sim); renderPoolChips(); refreshAssetPoolSelect(); }));
  const n=tks.length+simPool.length;
  const cnt=$('poolCount'); if(cnt) cnt.textContent='('+n+')';
  const rb=$('refreshPoolBtn'); if(rb) rb.style.display=tks.length?'':'none';
  // Past a handful of rows the filter shows; the list itself scrolls (style.css).
  const f=$('poolFilter');
  if(f){ f.style.display=n>POOL_FILTER_AT?'':'none'; if(n<=POOL_FILTER_AT) f.value=''; }
  filterPoolChips();
  updateLoadBtnLabel();
}
// Show only the rows whose ticker or full name holds the filter's text.
function filterPoolChips(){
  const box=$('poolChips'); if(!box) return;
  const f=$('poolFilter');
  const q=(f && f.style.display!=='none' ? f.value : '').trim().toLowerCase();
  let shown=0;
  box.querySelectorAll('.pool-row').forEach(c=>{ const hit=!q || (c.dataset.q||'').includes(q); c.hidden=!hit; if(hit) shown++; });
  const empty=$('poolFilterEmpty'); if(empty) empty.hidden=!(q && !shown);
  box.style.display=(q && !shown)?'none':'';
}
// The full name a ticker goes by: the one Yahoo gave when it was loaded, else the
// reference list's (ticker/names.js). '' when neither knows it.
function tickerName(tk){
  const e=priceCache[tk];
  return (e && e.name) || (window.DCA_TICKER_NAMES && window.DCA_TICKER_NAMES[tk]) || '';
}

// Remove a single ticker from the cached pool and reflect it everywhere.
function removeFromPool(tk){
  tk=String(tk||'').trim().toUpperCase();
  if(!tk || !priceCache[tk]) return;
  delete priceCache[tk];
  persistPriceCache();
  renderPoolChips();
  refreshAssetPoolSelect();
  if(loadedTickers().length) showStatus($('poolStatus'), tk+' removed.','ok');
  else hideStatus($('poolStatus'));
  markStale();   // a portfolio may have been holding it
}

// Drop the entire cached pool (the data the app shows on first open lives here).
function clearPool(){
  if(!loadedTickers().length && !simPool.length) return;
  priceCache={};
  persistPriceCache();
  simPool=[];
  persistSimPool();
  renderPoolChips();
  refreshAssetPoolSelect();
  hideStatus($('poolStatus'));
  markStale();   // every portfolio has lost the data behind it
  const inp=$('tickerPoolInput'); if(inp) inp.focus();
}

// Populate the "Add Asset" dropdown from the loaded pool: real tickers and
// simulated assets, grouped so the user can tell them apart.
function refreshAssetPoolSelect(){
  refreshRfTickerSelect();   // keep the Risk-Free ticker dropdown in sync with the pool
  const sel=$('assetPoolSelect'); if(!sel) return;
  const tks=loadedTickers();
  const prev=sel.value;
  if(!tks.length && !simPool.length){
    sel.innerHTML='<option value="">Add data in the Data tab first</option>';
    sel.disabled=true;
    return;
  }
  sel.disabled=false;
  let html='';
  if(tks.length) html+='<optgroup label="Tickers (real)">'+tks.map(tk=>`<option value="t:${tk}" data-chip="${escapeHtml(tickerName(tk))}">${tk}</option>`).join('')+'</optgroup>';
  if(simPool.length) html+='<optgroup label="Simulated">'+simPool.map(s=>`<option value="s:${escapeHtml(s.name)}">ƒ ${escapeHtml(s.name)}</option>`).join('')+'</optgroup>';
  sel.innerHTML=html;
  if(prev && [...sel.options].some(o=>o.value===prev)) sel.value=prev;
}

// Populate the Risk-Free "ticker" dropdown from the loaded real tickers (idle
// cash compounds with this ticker's price). Only real tickers are offered, since
// the risk-free price is resolved from the shared price cache. A previously chosen
// ticker that is no longer loaded is kept selectable so the choice is not lost.
function refreshRfTickerSelect(){
  const sel=$('rfTicker'); if(!sel) return;
  const p=getActive();
  const cur=p?((p.rf.ticker||'')).toUpperCase():'';
  const tks=loadedTickers();
  if(!tks.length && !cur){
    sel.innerHTML='<option value="">Load tickers in the Data tab first</option>';
    sel.value='';
    return;
  }
  let html='<option value=""> - select a ticker - </option>';
  html+=tks.map(tk=>`<option value="${escapeHtml(tk)}" data-chip="${escapeHtml(tickerName(tk))}">${escapeHtml(tk)}</option>`).join('');
  if(cur && !tks.includes(cur)) html+=`<option value="${escapeHtml(cur)}">${escapeHtml(cur)} (not loaded)</option>`;
  sel.innerHTML=html;
  sel.value=cur;
}

// On the Data tab the bottom action becomes "Load tickers" (it consumes the Date
// Range below and you can't simulate from here anyway); other tabs show Simulate/Reset.
function updateBtnRow(){
  const t=document.querySelector('.ctrl-tab.active');
  const dataTab=t?t.dataset.tab==='data':true;
  { const b=$('simBtn'); if(b) b.style.display=dataTab?'none':''; }
  { const c=$('optCancelBtn'); if(c) c.style.display=(!dataTab && optVars.length)?'':'none'; }
  // On the Data tab the bottom action mirrors the chosen download mode: "Load
  // tickers" for Real, "Add Simulated Asset" for Simulated. Other tabs show Simulate.
  const realMode=(typeof dataMode==='undefined' || dataMode==='real');
  const lb=$('loadTickersBtn'); if(lb) lb.style.display=(dataTab && realMode)?'':'none';
  const sb=$('addSimBtn'); if(sb) sb.style.display=(dataTab && !realMode)?'':'none';
}

// Parse the textarea and fetch every NOT-yet-cached ticker, downloading only the
// data we don't already hold: brand-new (or front-gapped) tickers get the full
// history, while cached tickers missing only recent days fetch just the tail.
// Each group is one batched Worker request (one daily request each).
// `only` (Refresh) is a list of loaded tickers to bring up to today instead.
async function loadTickerPool(only){
  const inp=$('tickerPoolInput');
  const list=only ? [...only] : [...new Set((inp.value||'').split(/[\s,;]+/).map(s=>s.trim().toUpperCase()).filter(Boolean))];
  if(!list.length){ showStatus($('poolStatus'), only ? 'No tickers are loaded yet.' : 'Enter at least one ticker.','error'); return; }
  if(!window.SharedYF){ showStatus($('poolStatus'),'Market data engine not loaded (shared.js).','error'); return; }

  const fetchEnd=isoDate(new Date());
  const fullNeed=[], tailNeed=[]; let tailStart=fetchEnd;
  for(const t of list){
    if(isTickerRangeCovered(t,POOL_FETCH_START,fetchEnd)) continue;
    const e=priceCache[t];
    if(e && e.coverageStart<=POOL_FETCH_START && e.coverageEnd<fetchEnd){
      tailNeed.push(t); const ts=SharedYF.tailStart(e); if(ts<tailStart) tailStart=ts;
    } else { fullNeed.push(t); }
  }
  const need=fullNeed.length+tailNeed.length;
  if(!need){
    showStatus($('poolStatus'), only ? 'Every loaded ticker is already up to date.' : 'All requested tickers are already cached.','ok');
    if(inp && !only) inp.value=''; renderPoolChips(); refreshAssetPoolSelect(); updateRateInfo();
    return;
  }
  if(SharedYF.getDailyRemaining()<=0){
    showStatus($('poolStatus'),'Daily limit reached: you\'ve used all '+SharedYF.getDailyLimit()+' data requests for today. They reset tomorrow; cached tickers still work.','error');
    updateRateInfo();
    return;
  }

  const reqsNeeded=(fullNeed.length?1:0)+(tailNeed.length?1:0);
  const loadBtn=$('loadTickersBtn'), refreshBtn=$('refreshPoolBtn');
  loadBtn.disabled=true; loadBtn.innerHTML='<span class="spinner"></span>Loading…';
  if(refreshBtn) refreshBtn.disabled=true;
  try{
    showStatus($('poolStatus'),'Fetching '+need+' ticker(s)'+(reqsNeeded>1?' in '+reqsNeeded+' requests':' in one request')+'…','loading');
    const failed=[]; let ok=0;
    const absorb=(group,start,map)=>{
      for(const t of group){
        if(storeBatchResult(t,map[t],start,fetchEnd)) ok++;
        else failed.push(t+(map[t]&&map[t].error?' ('+map[t].error+')':''));
      }
    };
    if(tailNeed.length){
      absorb(tailNeed, tailStart, await SharedYF.fetchPricesBatch(tailNeed,tailStart,fetchEnd));
      // A tail dated on a new basis replaces the cached history (storeBatchResult),
      // so that ticker needs its full history again.
      for(const t of tailNeed){ const e=priceCache[t]; if(e && e.coverageStart>POOL_FETCH_START && !fullNeed.includes(t)){ fullNeed.push(t); ok--; } }
    }
    if(fullNeed.length){ absorb(fullNeed, POOL_FETCH_START, await SharedYF.fetchPricesBatch(fullNeed,POOL_FETCH_START,fetchEnd)); }
    persistPriceCache();
    if(failed.length&&ok) showStatus($('poolStatus'),ok+' loaded · could not load: '+failed.join(', '),'warn');
    else if(failed.length) showStatus($('poolStatus'),'Could not load: '+failed.join(', '),'error');
    else showStatus($('poolStatus'),ok+(only?' ticker(s) refreshed to the latest close.':' ticker(s) loaded and cached.'),'ok');
    if(ok && !failed.length && inp && !only) inp.value='';
    renderPoolChips();
    refreshAssetPoolSelect();
    if(ok) markStale();   // fresh history behind an asset is a different run
  } catch(e){
    showStatus($('poolStatus'),'Load failed: '+e.message,'error');
  } finally {
    loadBtn.disabled=false; loadBtn.innerHTML=loadBtnLabel();
    if(refreshBtn) refreshBtn.disabled=false;
    updateRateInfo();
  }
}

// Reflect the device's remaining daily data requests in the Data tab.
function updateRateInfo(){
  const el=$('rateInfo'); if(!el || !window.SharedYF) return;
  const left=SharedYF.getDailyRemaining(), lim=SharedYF.getDailyLimit();
  el.textContent=left+' of '+lim+' daily data requests remaining on this device.';
  el.classList.toggle('rate-info-low', left<=1);
}

/* ─── PORTFOLIO MODEL ─── */
function makePortfolio(name, colorHex){
  return {
    id:++portfolioIdCounter,
    name: name||('Portfolio '+(portfolios.length+1)),
    colorSlot: portfolios.length, colorHex: pickedColor(colorHex),
    assets:[], assetIdCounter:0,
    topup:{ amount:5000, yearlyIncrease:0 },
    topupSched:{ period:'monthly', weekdays:[1], weekParity:0, daysOfMonth:[1], dayOfMonth:1, quarterStart:1, month:1 },
    rf:{ mode:'rate', rate:0, ticker:'' },
    // method-specific extras: reserveMode/reserveAssetId (rule-trigger),
    // lookbackMonths/rankWeights (dynamic-momentum).
    rebal:{ method:'towards-weight', cwTiming:'at-topup', buyFee:0.1, sellFee:0.1, reserveMode:'cash', reserveAssetId:null, lookbackMonths:6, rankWeights:[] },
    rebalSched:{ period:'quarterly', weekdays:[1], weekParity:0, daysOfMonth:[1], dayOfMonth:1, quarterStart:1, month:1 }
  };
}
function getActive(){ return portfolios.find(p=>p.id===activePortfolioId)||null; }
function totalWeight(p){ return (p?p.assets:[]).reduce((s,a)=>s+(a.weight||0),0); }

function addPortfolio(name, colorHex){
  const p=makePortfolio(name, colorHex);
  portfolios.push(p);
  activePortfolioId=p.id;
  return p;
}
function removePortfolio(id){
  portfolios=portfolios.filter(p=>p.id!==id);
  if(activePortfolioId===id) activePortfolioId=portfolios.length?portfolios[0].id:null;
  loadControlsFromActive();
  renderPortfolioList(); renderPfSelectors();
}
function duplicatePortfolio(id){
  const src=portfolios.find(p=>p.id===id); if(!src) return;
  const copy=JSON.parse(JSON.stringify(src));
  copy.id=++portfolioIdCounter;
  copy.name=src.name+' (copy)';
  copy.colorSlot=portfolios.length; copy.colorHex=null;
  // clear any cached price arrays carried by the deep copy
  copy.assets.forEach(a=>{ a.priceData=null; a.px=null; a.loaded=false; a.open=false; });
  const idx=portfolios.findIndex(p=>p.id===id);
  portfolios.splice(idx+1,0,copy);
  setActive(copy.id);
}
function setActive(id){
  activePortfolioId=id;
  loadControlsFromActive();
  renderPortfolioList();
  renderPfSelectors();
}

/* ─── PORTFOLIO TABS (Portfolios tab) ─── */
/* One compact tab per portfolio: click to edit it, double-click to rename. */
function renderPortfolioList(){
  const el=$('portfolioTabs'); if(!el) return;
  // Grab the + Add button before clearing - it lives inside this container after the
  // first render, so detach-and-reuse keeps its click listener intact across re-renders.
  const addBtn=$('addPortfolioBtn');
  el.innerHTML='';
  portfolios.forEach(p=>{
    const tab=document.createElement('div');
    tab.className='pf-tab'+(p.id===activePortfolioId?' active':'');
    tab.title=p.name;

    const dot=document.createElement('input');
    dot.type='color'; dot.className='pf-tab-dot'; dot.value=pfColor(p); dot.title='Pick colour';
    dot.setAttribute('data-no-stale',''); // a colour is a label, not an assumption
    dot.addEventListener('click',e=>e.stopPropagation());
    dot.addEventListener('input',e=>{ p.colorHex=e.target.value; renderViewSelectors(); refreshResultLabels(); });
    tab.appendChild(dot);

    const name=document.createElement('span');
    name.className='pf-tab-name'; name.textContent=p.name;
    tab.appendChild(name);

    tab.addEventListener('click',()=>{ if(optVars.length) return; if(p.id!==activePortfolioId){ setActive(p.id); switchSubTab('assets'); } });
    tab.addEventListener('dblclick',()=>startRenamePortfolio(tab, p));
    el.appendChild(tab);
  });
  // Keep the + Add button directly beside the last portfolio so it flows (and wraps) with the tabs.
  if(addBtn) el.appendChild(addBtn);
  updateSimBtnState();
}

/* Inline rename on the active tab (double-click), mirroring the scenario bar. */
function startRenamePortfolio(tab, p){
  const nameSpan=tab.querySelector('.pf-tab-name'); if(!nameSpan) return;
  const input=document.createElement('input');
  input.type='text'; input.className='pf-tab-rename'; input.value=p.name;
  input.setAttribute('data-no-stale',''); // a rename is a label, not an assumption
  input.addEventListener('click',e=>e.stopPropagation());
  input.addEventListener('dblclick',e=>e.stopPropagation());
  const commit=()=>{ p.name=input.value.trim()||p.name; renderPortfolioList(); renderViewSelectors(); refreshResultLabels(); };
  input.addEventListener('blur',commit);
  input.addEventListener('keydown',e=>{
    if(e.key==='Enter'){ e.preventDefault(); commit(); }
    if(e.key==='Escape'){ renderPortfolioList(); }
  });
  nameSpan.replaceWith(input);
  input.focus(); input.select();
}

/* The active tab is the portfolio being edited, so there is no separate selector to fill. */
function renderPfSelectors(){
  updateEditSectionVisibility();
}
function updateEditSectionVisibility(){
  const sec=$('pfEditSection'); if(sec) sec.style.display=portfolios.length?'':'none';
}

/* ─── LOAD ACTIVE PORTFOLIO INTO THE SIDEBAR CONTROLS ─── */
function selectRadio(name, value){
  document.querySelectorAll(`input[name="${name}"]`).forEach(r=>{
    const on=r.value===value; r.checked=on;
    const opt=r.closest('.radio-opt'); if(opt) opt.classList.toggle('selected',on);
  });
}
function loadControlsFromActive(){
  const p=getActive();
  const hasP=!!p;
  // disable/enable add-asset controls if there is no portfolio
  refreshAssetPoolSelect();
  ['addAssetBtn','assetPoolSelect'].forEach(id=>{ const e=$(id); if(e) e.disabled=!hasP; });
  if(!hasP){ renderAssetList(); return; }

  // Top-ups
  const tpfx=$('topupAmountPrefix'); if(tpfx) tpfx.textContent=currentCurrencySymbol||'$';
  $('topupAmount').value=fmtMoneyVal(p.topup.amount);
  $('topupYearlyInc').value=fmtMoneyVal(p.topup.yearlyIncrease||0);
  $('topupPeriod').value=p.topupSched.period;
  renderScheduleBox('topupScheduleBox','topupScheduleHint',p.topupSched);

  // Risk-free
  selectRadio('rfMode', p.rf.mode);
  $('rfRateRow').style.display=p.rf.mode==='ticker'?'none':'';
  $('rfTickerRow').style.display=p.rf.mode==='ticker'?'':'none';
  $('rfRate').value=fmtMoneyVal(p.rf.rate);
  refreshRfTickerSelect();

  // Rebalancing
  selectRadio('rebalMethod', p.rebal.method);
  selectRadio('cwTiming', p.rebal.cwTiming);
  const lbSel=$('lookbackMonths'); if(lbSel) lbSel.value=String(p.rebal.lookbackMonths||6);
  $('rebalPeriod').value=p.rebalSched.period;
  renderScheduleBox('rebalScheduleBox','rebalScheduleHint',p.rebalSched);
  $('buyFee').value=fmtMoneyVal(p.rebal.buyFee);
  $('sellFee').value=fmtMoneyVal(p.rebal.sellFee);

  renderAssetList();   // tail calls refreshRebalPanels() to show the right panels
  setMethodCollapsed(true);   // start collapsed showing the active portfolio's method
}

/* ─── ASSET MANAGEMENT (operates on the active portfolio) ─── */
function addAsset(cfg){
  const p=getActive(); if(!p) return null;
  const id=++p.assetIdCounter;
  const slot=Number.isInteger(cfg.colorSlot) && cfg.colorSlot>=0 ? cfg.colorSlot : p.assets.length;
  p.assets.forEach(a=>a.open=false);
  const asset={
    id, type:cfg.type||'custom', ticker:cfg.ticker||'', name:cfg.name||cfg.ticker||'Asset',
    colorSlot:slot, colorHex:pickedColor(cfg.colorHex),
    weight:cfg.weight!=null?cfg.weight:0,
    returnPct:cfg.returnPct!=null?cfg.returnPct:8, stdPct:cfg.stdPct!=null?cfg.stdPct:15,
    // Per-asset deploy trigger, used only by the Rule-Based method.
    trigger: cfg.trigger ? Object.assign(makeDefaultTrigger(), cfg.trigger) : makeDefaultTrigger(),
    loaded:false, open:true, priceData:null, px:null
  };
  p.assets.push(asset);
  renderAssetList();
  return asset;
}
function removeAsset(id){ const p=getActive(); if(!p) return; p.assets=p.assets.filter(a=>a.id!==id); renderAssetList(); renderPortfolioList(); }

// Asset currently being dragged in the asset list (id), shared across the per-card
// drag handlers wired up in renderAssetList.
let dragAssetId=null;

// Move asset `fromId` to sit before/after `targetId` in the active portfolio's
// asset order. That order drives the Composition Over Time stacking (the first
// asset is drawn on top), so dragging lets the user choose top/middle/bottom.
function reorderAssets(fromId, targetId, after){
  const p=getActive(); if(!p) return;
  const from=p.assets.findIndex(a=>a.id===fromId);
  if(from<0) return;
  const [moved]=p.assets.splice(from,1);
  let to=p.assets.findIndex(a=>a.id===targetId);
  if(to<0){ p.assets.splice(from,0,moved); return; }
  p.assets.splice(after?to+1:to, 0, moved);
  renderAssetList();
  renderPortfolioList();
  syncResultAssetOrder(p);
}

// After a reorder, keep an already-computed simulation result for this portfolio
// in sync so the Detailed Breakdown subsections reflect the new order without a re-run.
function syncResultAssetOrder(p){
  const res=simResults.find(r=>r.id===p.id);
  if(!res) return;
  res.assets.sort((x,y)=> p.assets.findIndex(a=>a.id===x.id) - p.assets.findIndex(a=>a.id===y.id));
  if(activeDetailId===p.id){ updatePriceChart(); updateCompChart(); updateTable(); }
}

function renderAssetList(){
  const el=$('assetList'); if(!el) return;
  const p=getActive();
  if(!p || !p.assets.length){
    el.innerHTML='<div style="color:var(--muted);font-size:.82rem;padding:8px 0">'+(p?'No assets added yet.':'Add a portfolio first.')+'</div>';
    renderWeightTable();
    syncOptUi();
    return;
  }
  // Assets are defined in the Data tab (real tickers or simulated assets); here they
  // are only referenced. Each row is therefore read-only and can only be dragged to
  // reorder (which sets the Composition stacking order) or removed with the bin.
  el.innerHTML='';
  p.assets.forEach(a=>{
    const card=document.createElement('div');
    card.className='sec-card';
    card.innerHTML=`
      <div class="sec-row-item" data-id="${a.id}">
        <span class="drag-handle" title="Drag to reorder. The top asset sits on top of the Composition Over Time chart" aria-label="Drag to reorder">⠿</span>
        ${assetDotHtml(a)}
        <span class="sec-name">${escapeHtml(a.name)}</span>
        <span class="sec-badge ${a.type==='ticker'?'badge-ticker':'badge-custom'}">${a.type==='ticker'?SVG_TICKER+' Ticker':SVG_CUSTOM+' Custom'}</span>
        ${SharedIcon.button('trash', 'Remove asset', 'sec-del-x', `id="aDel${a.id}"`)}
      </div>`;
    el.appendChild(card);

    // Drag to reorder. The card is only made draggable while the grip handle is held.
    const handle=card.querySelector('.drag-handle');
    handle.addEventListener('mousedown',()=>{ card.draggable=true; });
    handle.addEventListener('mouseup',()=>{ card.draggable=false; });
    card.addEventListener('dragstart',e=>{ dragAssetId=a.id; card.classList.add('dragging'); e.dataTransfer.effectAllowed='move'; try{ e.dataTransfer.setData('text/plain',String(a.id)); }catch(_){} });
    card.addEventListener('dragend',()=>{ card.draggable=false; dragAssetId=null; el.querySelectorAll('.sec-card').forEach(c=>c.classList.remove('dragging','drag-over')); });
    card.addEventListener('dragover',e=>{ if(dragAssetId==null||dragAssetId===a.id){ return; } e.preventDefault(); e.dataTransfer.dropEffect='move'; card.classList.add('drag-over'); });
    card.addEventListener('dragleave',()=>card.classList.remove('drag-over'));
    card.addEventListener('drop',e=>{
      e.preventDefault(); card.classList.remove('drag-over');
      if(dragAssetId==null||dragAssetId===a.id) return;
      const rect=card.getBoundingClientRect();
      reorderAssets(dragAssetId, a.id, e.clientY > rect.top+rect.height/2);
    });
    $(`aDel${a.id}`).addEventListener('click',e=>{ e.stopPropagation(); removeAsset(a.id); });
  });
  refreshRebalPanels();
}

// Picking a colour on any asset dot recolours that asset everywhere: the other dots
// showing it, the weight pie and, when a run is on screen, its charts. The dots are
// updated in place rather than re-rendered so the open picker stays open.
document.addEventListener('input',e=>{
  const dot=e.target.closest && e.target.closest('input.color-dot[data-dot-aid]'); if(!dot) return;
  const p=getActive(); if(!p) return;
  const aid=+dot.dataset.dotAid, a=p.assets.find(x=>x.id===aid); if(!a) return;
  a.colorHex=dot.value;
  document.querySelectorAll(`input.color-dot[data-dot-aid="${aid}"]`).forEach(d=>{ if(d!==dot) d.value=dot.value; });
  updateWeightPie();
  const res=simResults.filter(r=>r.id===p.id);
  res.forEach(r=>(r.assets||[]).forEach(x=>{ if(x.id===aid) x.colorHex=dot.value; }));
  if(res.length) refreshResultLabels();
});

/* ─── TARGET WEIGHTS (Rebalancing subtab) ─────────────────────────────────────
   The weight pie + editable table only make sense for weight-based methods. New
   rebalancing methods that don't depend on a static weight just return false from
   methodNeedsWeights() and the whole block stays hidden. ─────────────────────── */
function methodNeedsWeights(method){
  // Rule-Based also uses target weights: they set how much of the portfolio each
  // asset deploys toward when its trigger fires (the reserve holds the rest).
  return method==='towards-weight' || method==='constant-weight' || method==='constant-allocation' || method==='rule-trigger';
}
let weightPieChart=null;
function renderWeightTable(){
  const wrap=$('rebalWeights'); if(!wrap) return;
  const p=getActive();
  const show=!!(p && p.assets.length && methodNeedsWeights(p.rebal.method));
  wrap.style.display=show?'':'none';
  if(!show){ updateSimBtnState(); return; }

  // Target Weights mean something different per method, so fold the active one
  // into the tooltip instead of a separate helper line.
  const explain=WEIGHT_EXPLAIN[p.rebal.method]||'';
  const tipEl=$('weightTip'); if(tipEl) tipEl.setAttribute('data-tip', explain+' All weights must sum to 100%.');

  const tableWrap=$('weightTableWrap');
  tableWrap.innerHTML=`<div class="weight-table">${
    p.assets.map(a=>`
      <div class="weight-row">
        <span class="wt-name">${assetDotHtml(a)}<span class="wt-label">${a.name}</span></span>
        <span class="wt-input"><input class="num-input" id="wt${a.id}" type="number" data-unit="%" min="0" max="100" step="1" value="${a.weight}"/><span class="wt-pct">%</span></span>
      </div>`).join('')
  }<div class="weight-row wt-total"><span class="wt-name">Total</span><span class="wt-input" id="wtTotalCell"></span></div></div>`;

  p.assets.forEach(a=>{
    $(`wt${a.id}`).addEventListener('input',e=>{
      a.weight=Math.max(0,parseFloat(e.target.value)||0);
      refreshWeightTotals();
      updateWeightPie();
      updateSimBtnState();
    });
  });
  refreshWeightTotals();
  updateWeightPie();
  updateSimBtnState();
}
function refreshWeightTotals(){
  const p=getActive(); if(!p) return;
  const t=totalWeight(p);
  const ok=Math.abs(t-100)<0.5;
  const cell=$('wtTotalCell'); if(cell) cell.textContent=fmt.num(t,1)+'%'+(ok?'':' ⚠');
  const row=cell?cell.closest('.wt-total'):null;
  if(row) row.classList.toggle('bad',!ok);
}
function updateWeightPie(){
  const cv=$('weightPieCanvas'); if(!cv || typeof Chart==='undefined') return;
  const p=getActive(); if(!p) return;
  const labels=p.assets.map(a=>a.name);
  const data=p.assets.map(a=>a.weight||0);
  const colors=p.assets.map(assetColor);
  const allZero=data.every(v=>v<=0);
  if(weightPieChart){
    weightPieChart.data.labels=labels;
    weightPieChart.data.datasets[0].data=allZero?data.map(()=>1):data;
    weightPieChart.data.datasets[0].backgroundColor=colors;
    weightPieChart.data.datasets[0].borderColor=cssVar('--panel');
    weightPieChart.update();
    return;
  }
  weightPieChart=new Chart(cv.getContext('2d'),{
    type:'doughnut',
    data:{ labels, datasets:[{ data:allZero?data.map(()=>1):data, backgroundColor:colors, borderColor:cssVar('--panel'), borderWidth:2 }] },
    options:{
      responsive:true, maintainAspectRatio:true, cutout:'58%',
      plugins:{
        legend:{ display:false },
        /* The shared hover card, for the same reason every other chart here
           uses it — one mark per row, drawn as the chart draws it — and
           because this canvas is ~120px across, which used to clip the
           built-in bubble at the canvas edge. */
        tooltip:SharedChartTip.options({ callbacks:{ title:()=>'', label:(c)=>{ const ap=getActive(); const a=ap&&ap.assets[c.dataIndex]; return `${c.label}: ${fmt.num(a?a.weight:0,1)}%`; } } })
      }
    }
  });
}

/* ─── DYNAMIC-WEIGHT & RULE-BASED PANELS (Rebalancing subtab) ──────────────────
   These mirror renderWeightTable(): build a small editable table per method and
   bind it back to the active portfolio. refreshRebalPanels() is the single entry
   point that shows/hides the right blocks for the selected method. */
function methodNeedsRankWeights(method){ return method==='dynamic-momentum'; }
function methodNeedsTriggers(method){ return method==='rule-trigger'; }

function refreshRebalPanels(){
  const p=getActive();
  const method=p?p.rebal.method:'towards-weight';
  // Trend Following always deploys at top-up (like Constant Allocation), so it has
  // no separate Rebalance Timing; only Constant Weight exposes that choice.
  const showTiming = method==='constant-weight';
  const co=$('constantWeightOpts'); if(co) co.style.display=showTiming?'':'none';
  const sw=$('rebalScheduleWrap'); if(sw) sw.style.display=(showTiming && p && p.rebal.cwTiming==='schedule')?'':'none';
  const dyn=$('dynamicOpts'); if(dyn) dyn.style.display=methodNeedsRankWeights(method)?'':'none';
  const rule=$('ruleOpts'); if(rule) rule.style.display=methodNeedsTriggers(method)?'':'none';
  renderWeightTable();
  renderRankWeightTable();
  if(methodNeedsTriggers(method)){ populateReserveSelect(); renderTriggerTable(); }
  syncOptUi();
}

/* ── Dynamic weight: per-rank target weights + momentum lookback ── */
function rankWeightTotal(p){ return ((p&&p.rebal.rankWeights)||[]).reduce((s,w)=>s+(w||0),0); }
function renderRankWeightTable(){
  const wrap=$('rankWeightTableWrap'); if(!wrap) return;
  const p=getActive();
  if(!p || !methodNeedsRankWeights(p.rebal.method)){ wrap.innerHTML=''; return; }
  const lb=$('lookbackMonths'); if(lb) lb.value=String(p.rebal.lookbackMonths||6);
  const n=p.assets.length;
  if(!n){ wrap.innerHTML='<div class="field-sub">Add assets to set rank weights.</div>'; return; }
  // Keep rankWeights length == asset count: default to an equal split, pad/truncate.
  let rw=(p.rebal.rankWeights&&p.rebal.rankWeights.length)?p.rebal.rankWeights.slice():p.assets.map(()=>Math.round(1000/n)/10);
  rw=rw.slice(0,n); while(rw.length<n) rw.push(0);
  p.rebal.rankWeights=rw;
  wrap.innerHTML=`<div class="weight-table">${
    rw.map((w,idx)=>`
      <div class="weight-row">
        <span class="wt-name"><span class="wt-label">Rank ${idx+1}${idx===0?' · best':''}</span></span>
        <span class="wt-input"><input class="num-input" id="rw${idx}" type="number" data-unit="%" min="0" max="100" step="1" value="${w}"/><span class="wt-pct">%</span></span>
      </div>`).join('')
  }<div class="weight-row wt-total"><span class="wt-name">Total</span><span class="wt-input" id="rwTotalCell"></span></div></div>`;
  rw.forEach((w,idx)=>{
    $(`rw${idx}`).addEventListener('input',e=>{
      p.rebal.rankWeights[idx]=Math.max(0,parseFloat(e.target.value)||0);
      refreshRankTotals(); updateSimBtnState();
    });
  });
  refreshRankTotals(); updateSimBtnState();
}
function refreshRankTotals(){
  const p=getActive(); if(!p) return;
  const t=rankWeightTotal(p);
  const ok=Math.abs(t-100)<0.5;
  const cell=$('rwTotalCell'); if(cell) cell.textContent=fmt.num(t,1)+'%'+(ok?'':' ⚠');
  const row=cell?cell.closest('.wt-total'):null; if(row) row.classList.toggle('bad',!ok);
}

/* ── Rule-based: reserve selector + per-asset deploy triggers ── */
// One static explainer for the Trigger dropdown itself, listing what every option does.
// The per-asset icon in the card header stays dynamic (triggerPlainDesc); this one is about
// the choices on offer, so it does not depend on the asset or its current settings.
/* Eight trigger types used to arrive as one list on every trigger card. The
   card already knows which type is selected, so the tip carries that one. */
const TRIGGER_TYPE_TIPS = {
  'at-topup':       'No waiting: the asset moves toward its target weight at every top-up.',
  'pct':            'Fires when the price moves your set % from the reference you pick: the period open, or the previous top or bottom over your lookback.',
  'tech-rsi':       'Fires when RSI drops below the oversold level.',
  'tech-ma-cross':  'Fires on a golden cross, the fast moving average crossing above the slow one.',
  'tech-bollinger': 'Fires when the price closes below the lower Bollinger Band.',
  'tech-macd-cross':'Fires when the MACD line crosses above its signal line.',
  'tech-macd-hist': 'Fires when the MACD histogram turns positive.',
  'tech-adx':       'Fires when ADX shows a trend stronger than your threshold.'
};
const TRIGGER_TYPE_TIP = 'What has to happen before this asset draws from the reserve.';
const TRIGGER_TYPE_LABEL = { 'at-topup':'Invest at Top-up', 'pct':'Price % move', 'tech-rsi':'RSI oversold', 'tech-ma-cross':'MA crossover', 'tech-bollinger':'Bollinger dip', 'tech-macd-cross':'MACD cross', 'tech-macd-hist':'MACD histogram', 'tech-adx':'ADX trend' };
// Single Reserve dropdown: the Risk-Free Account (cash) plus every asset as a
// holding option. This replaces the old two-part "Reserve mode + Reserve asset"
// pair so there is just one control to set.
function populateReserveSelect(){
  const sel=$('reserveSelect'); const p=getActive(); if(!sel||!p) return;
  syncReserveTip(p);
  const assetOpts=p.assets.map(a=>`<option value="asset:${a.id}">Hold in ${a.name}</option>`).join('');
  sel.innerHTML=`<option value="cash">Risk-Free Account</option>${assetOpts}`;
  if((p.rebal.reserveMode||'cash')==='asset'){
    if(p.rebal.reserveAssetId==null || !p.assets.some(a=>a.id===p.rebal.reserveAssetId))
      p.rebal.reserveAssetId = p.assets.length?p.assets[0].id:null;
    sel.value = p.rebal.reserveAssetId!=null ? `asset:${p.rebal.reserveAssetId}` : 'cash';
    if(sel.value==='cash') p.rebal.reserveMode='cash';
  } else {
    sel.value='cash';
  }
}
/* The Reserve tip names the reserve that is actually selected: cash earns the
   risk-free yield, a holding follows its own price until it is deployed. */
function syncReserveTip(p){
  const el=$('reserveTip'); if(!el) return;
  const asset=(p.rebal.reserveMode==='asset')
    ? p.assets.find(a=>a.id===p.rebal.reserveAssetId) : null;
  el.setAttribute('data-tip', asset
    ? `Top-ups wait in ${asset.name}, following its price, until a trigger fires.`
    : 'Top-ups wait as cash in the Risk-Free Account, earning its yield, until a trigger fires.');
}

// One plain-language sentence describing what an asset's trigger does, shown as a
// hover tooltip on each trigger card. Kept simple and em-dash free.
function triggerPlainDesc(a){
  const tr=a.trigger||makeDefaultTrigger();
  const name=a.name, periodWord=tr.period==='weekly'?'week':'month';
  let s;
  switch(tr.type){
    case 'at-topup':        return `Invest into ${name} immediately at every top-up, deploying the reserve toward its target weight with no waiting.`;
    case 'tech-ma-cross':   s=`Invest cash into ${name} on a golden cross, the fast moving average crossing above the slow one.`; break;
    case 'tech-rsi':        s=`Invest cash into ${name} when its RSI falls below the oversold level.`; break;
    case 'tech-bollinger':  s=`Invest cash into ${name} when it dips below the lower Bollinger Band.`; break;
    case 'tech-macd-cross': s=`Invest cash into ${name} when its MACD line crosses above the signal line.`; break;
    case 'tech-macd-hist':  s=`Invest cash into ${name} when its MACD histogram turns positive.`; break;
    case 'tech-adx':        s=`Invest cash into ${name} when its ADX shows a strong trend.`; break;
    default: {
      // Price % move. The sentence names the anchor the move is measured from, because
      // "falls 10%" means something quite different against a month open than against
      // the previous top.
      const rise=tr.direction==='rise', ref=trigRef(tr);
      if(ref==='period'){
        s = `Invest cash into ${name} when its price ${rise?'rises':'falls'} ${tr.pct}% from the ${periodWord} open.`;
      } else {
        const lb=trigLookback(tr);
        s = `Invest cash into ${name} when its price ${rise?'rises':'falls'} ${tr.pct}% ${rise?'above':'below'} its previous ${ref}, the ${ref==='top'?'highest':'lowest'} close in the ${lb} ${lb===1?'bar':'bars'} before that day.`;
        // Worth saying plainly: the window rolls, so the anchor follows the price rather
        // than standing still, and there is no calendar limiting how often this fires.
        s += ` The window rolls forward with the price, so this deploys on every day the move still holds and goes quiet once the ${ref==='top'?'high':'low'} it is measured against has ${ref==='top'?'fallen':'risen'} to meet it.`;
      }
      break;
    }
  }
  // The End-of-period fallback closes a firing bucket, so it has nothing to close on a
  // rolling top/bottom anchor, which has no bucket.
  if(tr.eom && trigBuckets(tr)) s+=` If it never fires within the ${periodWord}, invest on that ${periodWord}'s last trading day.`;
  return s;
}
function triggerParamsHtml(a){
  const tr=a.trigger||makeDefaultTrigger(); const t=tr.tech||{}; const aid=a.id;
  const periodWord=tr.period==='weekly'?'Week':'Month';
  // Shared "invest at end of period if target not reached" toggle (mirrors the single-asset tool).
  const eomRow=`<label class="tech-eom"><input type="checkbox" class="trig-eom" data-aid="${aid}" ${tr.eom?'checked':''}/> Invest at End of ${periodWord} if target not reached</label>`;
  // Frequency (month/week) buckets the signal so "invest once per period" and the
  // End-of-period fallback behave like the single-asset tool. Only the technical triggers
  // show this row: Month open / Week open already carry the bucket in the "From" choice,
  // and a rolling top/bottom anchor has none to set.
  const freqRow=`<div class="param-row"><label>Frequency</label>
      <select class="sel-input trig-period" data-role="freq" data-aid="${aid}" style="cursor:pointer">
        <option value="monthly" ${tr.period!=='weekly'?'selected':''}>Monthly</option>
        <option value="weekly" ${tr.period==='weekly'?'selected':''}>Weekly</option>
      </select></div>`;
  if(tr.type==='at-topup'){
    // No trigger to configure: this asset deploys straight to its target weight
    // on every top-up, so there are no parameters.
    return `<div class="field-sub" style="margin-top:2px">Deploys toward this asset's target weight on every top-up, with no waiting for a price move or signal.</div>`;
  }
  if(tr.type==='pct'){
    // "From" is the reference price the % move is measured against. The two calendar
    // anchors fix the firing bucket as well, so they take the Frequency the End-of-period
    // fallback closes. A previous top/bottom anchor is bucketless: it asks for the
    // lookback window the extreme is drawn from instead, and that window is what stops it
    // firing forever.
    const ref=trigRef(tr), cal=ref==='period', lb=trigLookback(tr);
    const lookbackRow=`<div class="param-row"><label>Lookback</label><div class="affix-wrap unit-days"><input class="affix-input has-suffix trig-lookback" data-aid="${aid}" type="number" inputmode="numeric" min="1" step="1" value="${lb}"/><span class="suffix">bars</span></div></div>
      <div class="field-sub">The previous ${ref} is the ${ref==='top'?'highest':'lowest'} close in the ${lb} ${lb===1?'bar':'bars'} before each day, so it moves with the price and this deploys on every day the move holds.</div>`;
    return `<div class="param-row"><label>Direction</label>
        <select class="sel-input trig-dir" data-aid="${aid}" style="cursor:pointer">
          <option value="drop" ${tr.direction!=='rise'?'selected':''}>Falls by</option>
          <option value="rise" ${tr.direction==='rise'?'selected':''}>Rises by</option>
        </select></div>
      <div class="param-row"><label>Amount</label><div class="affix-wrap unit-x"><input class="affix-input has-suffix trig-pct" data-aid="${aid}" type="number" inputmode="decimal" min="0.1" step="0.1" value="${tr.pct}"/><span class="suffix">%</span></div></div>
      <div class="param-row"><label>From</label>
        <select class="sel-input trig-period" data-role="ref" data-aid="${aid}" style="cursor:pointer">
          <option value="monthly" ${cal&&tr.period!=='weekly'?'selected':''}>Month open</option>
          <option value="weekly" ${cal&&tr.period==='weekly'?'selected':''}>Week open</option>
          <option value="top" ${ref==='top'?'selected':''}>Previous top</option>
          <option value="bottom" ${ref==='bottom'?'selected':''}>Previous bottom</option>
        </select></div>${cal?eomRow:lookbackRow}`;
  }
  // The same markup as the main page's style settings (script.js styleParamsHtml):
  // a look-back carries its unit inside the field, and a choice is a sel-input.
  const maSel=(k,val)=>`<select class="sel-input ttk" data-aid="${aid}" data-k="${k}" style="cursor:pointer"><option value="sma" ${val==='sma'?'selected':''}>SMA</option><option value="ema" ${val==='ema'?'selected':''}>EMA</option></select>`;
  const num=(k,val,min,max,step)=>`<input class="num-input ttk" data-aid="${aid}" data-k="${k}" type="number" min="${min}" max="${max}" step="${step||1}" value="${val}"/>`;
  const days=(k,val,min,max)=>`<div class="affix-wrap unit-days"><input class="affix-input has-suffix ttk" data-aid="${aid}" data-k="${k}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" value="${val}"/><span class="suffix">days</span></div>`;
  let body='';
  if(tr.type==='tech-rsi') body=`<div class="param-row"><label>RSI period</label>${days('rsiPeriod',t.rsiPeriod,2,100)}</div><div class="param-row"><label>Oversold &lt;</label>${num('rsiOversold',t.rsiOversold,1,99)}</div>`;
  else if(tr.type==='tech-ma-cross') body=`<div class="param-row"><label>Fast MA</label><div class="param-grp">${maSel('fastMaType',t.fastMaType)}${days('fastMaLen',t.fastMaLen,1,400)}</div></div><div class="param-row"><label>Slow MA</label><div class="param-grp">${maSel('slowMaType',t.slowMaType)}${days('slowMaLen',t.slowMaLen,1,400)}</div></div>`;
  else if(tr.type==='tech-bollinger') body=`<div class="param-row"><label>MA period</label>${days('bbPeriod',t.bbPeriod,2,200)}</div><div class="param-row"><label>Deviations</label><div class="affix-wrap unit-x"><input class="affix-input has-suffix ttk" data-aid="${aid}" data-k="bbStd" type="number" inputmode="decimal" min="0.5" max="5" step="0.1" value="${t.bbStd}"/><span class="suffix">×</span></div></div>`;
  else if(tr.type==='tech-macd-cross'||tr.type==='tech-macd-hist') body=`<div class="param-row"><label>Fast EMA</label>${days('macdFast',t.macdFast,1,100)}</div><div class="param-row"><label>Slow EMA</label>${days('macdSlow',t.macdSlow,1,200)}</div><div class="param-row"><label>Signal EMA</label>${days('macdSignal',t.macdSignal,1,100)}</div>`;
  else if(tr.type==='tech-adx') body=`<div class="param-row"><label>ADX period</label>${days('adxPeriod',t.adxPeriod,2,100)}</div><div class="param-row"><label>Trend &gt;</label>${num('adxThreshold',t.adxThreshold,1,100)}</div>`;
  return body+freqRow+eomRow;
}
// Compact one-line summary of an asset's trigger, shown on the collapsed card.
function triggerSummary(a){
  const tr=a.trigger||makeDefaultTrigger();
  let s=TRIGGER_TYPE_LABEL[tr.type]||'Trigger';
  if(tr.type==='at-topup') return s+' · no wait';
  if(tr.type==='pct'){
    const ref=trigRef(tr);
    s+=` · ${tr.direction==='rise'?'rises':'falls'} ${tr.pct}%`;
    if(ref!=='period') return s+` from prev ${ref} · ${trigLookback(tr)}-bar window`;
  }
  // Frequency and the End-of-period fallback only exist where the signal is bucketed, so
  // a rolling top/bottom anchor has already returned above.
  s+=` · ${tr.period==='weekly'?'weekly':'monthly'}`;
  if(tr.eom) s+=' · +EoP';
  return s;
}
function renderTriggerTable(){
  const wrap=$('triggerTableWrap'); const p=getActive(); if(!wrap||!p) return;
  if(!methodNeedsTriggers(p.rebal.method)){ wrap.innerHTML=''; return; }
  if(!p.assets.length){ wrap.innerHTML='<div class="field-sub">Add assets to configure triggers.</div>'; return; }
  const reserveId=(p.rebal.reserveMode==='asset')?p.rebal.reserveAssetId:null;
  wrap.innerHTML=p.assets.map(a=>{
    if(a.id===reserveId)
      return `<div class="trigger-card"><div class="trigger-head">${assetDotHtml(a)}<span class="wt-label">${a.name}</span><span class="trigger-reserve-tag">Reserve</span></div></div>`;
    const tr=a.trigger||makeDefaultTrigger();
    const collapsed=trigCollapsed.has(a.id);
    return `<div class="trigger-card${collapsed?' is-collapsed':''}">
      <div class="trigger-head trigger-toggle" data-aid="${a.id}" role="button" tabindex="0" title="Show or hide this trigger's settings">
        <span class="trig-chevron" aria-hidden="true">▾</span>
        ${assetDotHtml(a)}<span class="wt-label">${a.name}</span>
        <span class="tip-icon" data-tip="${triggerPlainDesc(a)}">i</span></div>
      <div class="trigger-summary">${triggerSummary(a)}</div>
      <div class="trigger-body">
        <div class="param-row"><label>Trigger <span class="tip-icon" data-tip="${TRIGGER_TYPE_TIP} ${TRIGGER_TYPE_TIPS[tr.type]||''}">?</span></label>
          <select class="num-input trig-type" data-aid="${a.id}" style="cursor:pointer">${
            Object.keys(TRIGGER_TYPE_LABEL).map(k=>`<option value="${k}" ${tr.type===k?'selected':''}>${TRIGGER_TYPE_LABEL[k]}</option>`).join('')
          }</select></div>
        <div class="trig-params">${triggerParamsHtml(a)}</div>
      </div>
    </div>`;
  }).join('');
  wireTriggerTable();
  addTriggerGauges(wrap, p);
  syncOptUi();
}
function wireTriggerTable(){
  const p=getActive(); if(!p) return;
  const getAsset=el=>p.assets.find(a=>a.id===+el.dataset.aid);
  // Expand/collapse each asset's trigger config form. The header acts as the toggle;
  // collapsed state is per asset id and survives re-renders.
  const toggle=el=>{ const id=+el.dataset.aid; if(trigCollapsed.has(id)) trigCollapsed.delete(id); else trigCollapsed.add(id); renderTriggerTable(); };
  document.querySelectorAll('#triggerTableWrap .trigger-toggle').forEach(h=>{
    h.addEventListener('click',e=>{ if(e.target.closest('.tip-icon, .color-dot')) return; toggle(h); });
    h.addEventListener('keydown',e=>{ if(e.target.closest('.color-dot')) return; if(e.key==='Enter'||e.key===' '){ e.preventDefault(); toggle(h); } });
  });
  document.querySelectorAll('#triggerTableWrap .trig-type').forEach(sel=>sel.addEventListener('change',e=>{
    const a=getAsset(e.target); if(!a) return; a.trigger.type=e.target.value; renderTriggerTable();  // params depend on type
  }));
  document.querySelectorAll('#triggerTableWrap .trig-dir').forEach(sel=>sel.addEventListener('change',e=>{ const a=getAsset(e.target); if(a){ a.trigger.direction=e.target.value; renderTriggerTable(); } }));
  document.querySelectorAll('#triggerTableWrap .trig-pct').forEach(inp=>inp.addEventListener('input',e=>{ const a=getAsset(e.target); if(a) a.trigger.pct=Math.max(0,parseFloat(e.target.value)||0); }));
  // Lookback is the rolling top/bottom window, in bars. Re-render so the sentence under
  // the field and the collapsed summary quote the new window.
  document.querySelectorAll('#triggerTableWrap .trig-lookback').forEach(inp=>inp.addEventListener('change',e=>{
    const a=getAsset(e.target); if(!a) return;
    const v=parseInt(e.target.value,10);
    a.trigger.lookback = isNaN(v) ? DEFAULT_TRIGGER_LOOKBACK : Math.max(1,v);
    renderTriggerTable();
  }));
  // Two selects share the trig-period class. data-role="ref" is the Price % move "From"
  // anchor: Month/Week open set the reference AND the firing bucket, while Previous
  // top/bottom set only the reference and take a lookback window instead of a bucket.
  // data-role="freq" is the technical triggers' bucket. Either way re-render, so the
  // End-of-period label word, which of the Frequency / Lookback rows shows, and the
  // tooltip all follow.
  document.querySelectorAll('#triggerTableWrap .trig-period').forEach(sel=>sel.addEventListener('change',e=>{
    const a=getAsset(e.target); if(!a) return;
    const v=e.target.value;
    if(e.target.dataset.role==='ref'){
      if(v==='top'||v==='bottom') a.trigger.ref=v;
      else { a.trigger.ref='period'; a.trigger.period=v; }
    } else a.trigger.period=v;
    renderTriggerTable();
  }));
  document.querySelectorAll('#triggerTableWrap .trig-eom').forEach(cb=>cb.addEventListener('change',e=>{ const a=getAsset(e.target); if(a){ a.trigger.eom=e.target.checked; renderTriggerTable(); } }));
  document.querySelectorAll('#triggerTableWrap .ttk').forEach(el=>{
    const handler=e=>{ const a=getAsset(e.target); if(!a) return; a.trigger.tech=a.trigger.tech||{}; const k=e.target.dataset.k; a.trigger.tech[k]= e.target.tagName==='SELECT' ? e.target.value : (parseFloat(e.target.value)||0); };
    el.addEventListener(el.tagName==='SELECT'?'change':'input', handler);
  });
}

/* ─── PORTFOLIO BAR ACTIONS (act on the active portfolio) ─── */
$('addPortfolioBtn').addEventListener('click',()=>{
  addPortfolio();   // auto-named "Portfolio N" with an auto colour - rename by double-click
  loadControlsFromActive(); renderPortfolioList(); renderPfSelectors();
  switchSubTab('assets');
});
$('dupPortfolioBtn').addEventListener('click',()=>{ if(activePortfolioId!=null) duplicatePortfolio(activePortfolioId); });
$('delPortfolioBtn').addEventListener('click',()=>{ if(activePortfolioId!=null) removePortfolio(activePortfolioId); });

/* ─── SEARCHABLE ASSET PICKERS ─── */
// Type a ticker or any part of its full name (shown as the row's chip). The select
// stays the field of record; the combo follows its refills (dropdown.js).
if(window.SharedDropdown){
  const ap=SharedDropdown.searchable($('assetPoolSelect'),{placeholder:'Search ticker or name…', minWidth:380});
  if(ap){ ap.input.style.flex='1'; ap.input.style.minWidth='0'; }
  SharedDropdown.searchable($('rfTicker'),{placeholder:'Search ticker or name…', minWidth:380});
}

/* ─── TICKER POOL WIRING (Data tab) ─── */
$('loadTickersBtn').addEventListener('click', ()=>loadTickerPool());
{ const rb=$('refreshPoolBtn'); if(rb) rb.addEventListener('click', ()=>loadTickerPool(loadedTickers())); }
{ const pf=$('poolFilter'); if(pf) pf.addEventListener('input', filterPoolChips); }
// The Loaded assets list stays folded until asked for: most visits never need it.
{ const pt=$('poolToggle'), pb=$('poolBody'); if(pt && pb) pt.addEventListener('click', ()=>{ const open=pb.hidden; pb.hidden=!open; pt.setAttribute('aria-expanded', String(open)); }); }
{ const cb=$('clearPoolBtn'); if(cb) cb.addEventListener('click', clearPool); }
$('tickerPoolInput').addEventListener('keydown', e=>{ if(e.key==='Enter' && !e.shiftKey){ e.preventDefault(); loadTickerPool(); } });

/* ─── DATA MODE TOGGLE (Real ↔ Simulated) ─── */
let dataMode='real';
function setDataMode(mode){
  dataMode = mode==='simulated' ? 'simulated' : 'real';
  document.querySelectorAll('#dataModeToggle .seg-btn').forEach(b=>b.classList.toggle('active', b.dataset.dmode===dataMode));
  const real=$('dataRealPanel'), sim=$('dataSimPanel');
  if(real) real.style.display = dataMode==='real' ? '' : 'none';
  if(sim) sim.style.display = dataMode==='simulated' ? '' : 'none';
  updateBtnRow();
}
document.querySelectorAll('#dataModeToggle .seg-btn').forEach(b=>{
  b.addEventListener('click', ()=>setDataMode(b.dataset.dmode));
});
{ const addSim=$('addSimBtn'); if(addSim) addSim.addEventListener('click', ()=>{
  const name=$('simNameInput').value;
  const ret=parseFloat($('simReturnInput').value);
  const std=parseFloat($('simStdInput').value);
  const r=addSimAsset(name, Number.isFinite(ret)?ret:0, Number.isFinite(std)?std:0);
  if(r.error){ showStatus($('simStatus'), r.error, 'error'); return; }
  showStatus($('simStatus'), 'Simulated asset "'+name.trim()+'" added.', 'ok');
  $('simNameInput').value='';
  renderPoolChips();
  refreshAssetPoolSelect();
}); }

/* ─── ADD ASSET BUTTON ─── */
// The Assets dropdown lists the loaded pool: real tickers (value "t:TICKER") and
// simulated assets (value "s:Name"). Adding just references the chosen pool entry.
$('addAssetBtn').addEventListener('click', ()=>{
  if(!getActive()){ showStatus($('assetFetchStatus'),'Add a portfolio first.','error'); return; }
  const val=($('assetPoolSelect').value||'');
  if(!val){ showStatus($('assetFetchStatus'),'Add tickers or simulated assets in the Data tab first.','error'); return; }
  if(val.startsWith('t:')){
    const ticker=val.slice(2).trim().toUpperCase();
    if(!priceCache[ticker]){ showStatus($('assetFetchStatus'),ticker+' is not loaded: add it in the Data tab first.','error'); return; }
    // Price data is shared via priceCache (loaded up front in the Data tab), so
    // adding the same ticker to multiple portfolios costs no extra request.
    const asset=addAsset({type:'ticker', ticker, name:ticker});
    asset.loaded=true;
    const e=priceCache[ticker];
    if(e && e.kind==='stock' && e.source==='stooq'){ showStatus($('assetFetchStatus'),'⚠️ '+ticker+' was loaded from Stooq: stock prices there are <strong>not</strong> adjusted for splits/dividends.','warn'); }
    else showStatus($('assetFetchStatus'),ticker+' added from cached data.','ok');
    renderAssetList(); renderPortfolioList();
  } else if(val.startsWith('s:')){
    const def=findSim(val.slice(2));
    if(!def){ showStatus($('assetFetchStatus'),'That simulated asset is no longer in the pool.','error'); return; }
    addAsset({type:'custom', name:def.name, returnPct:def.returnPct, stdPct:def.stdPct});
    showStatus($('assetFetchStatus'),def.name+' added.','ok'); renderPortfolioList();
  }
});

/* ─── SCHEDULE EDITOR ─── */
function renderScheduleBox(boxId, hintId, sched){
  const box=$(boxId), hint=$(hintId); if(!box||!hint) return;
  const p=sched.period;
  const isRebal=/rebal/i.test(boxId);
  const verb=isRebal?'Rebalance':'Top-up';
  const onceLabel=isRebal?'One rebalance per year':'One top-up per year';
  // Each day setting carries its own gauge (optimise mode); syncOptUi shows the
  // ones that are one setting as they stand (a single weekday, a single day).
  const gauge=(f,word)=>optBtnHtml((isRebal?'rebalSched.':'topupSched.')+f, verb+' '+word);
  if(p==='weekly'||p==='fortnightly'){
    let html='<div class="sched-wd-row"><div class="weekday-grid">'+WEEKDAYS.map((w,i)=>{
      const v=i+1, on=sched.weekdays.includes(v);
      return `<div class="weekday-chip${on?' active':''}" data-wd="${v}">${w}</div>`;
    }).join('')+'</div>'+gauge('weekday','weekday')+'</div>';
    if(p==='fortnightly'){
      if(sched.weekParity!==0&&sched.weekParity!==1) sched.weekParity=0;
      html+=`<div class="sched-inline" style="margin-top:8px"><label>Week ${gauge('parity','week')}</label>
        <div class="weekday-grid" style="display:inline-flex">
          <div class="weekday-chip wp-chip${sched.weekParity===0?' active':''}" data-wp="0">First week</div>
          <div class="weekday-chip wp-chip${sched.weekParity===1?' active':''}" data-wp="1">Second week</div>
        </div></div>`;
    }
    box.innerHTML=html;
    box.querySelectorAll('.weekday-chip[data-wd]').forEach(chip=>{
      chip.addEventListener('click',()=>{
        const v=+chip.dataset.wd;
        const idx=sched.weekdays.indexOf(v);
        if(idx>=0){ if(sched.weekdays.length>1) sched.weekdays.splice(idx,1); }
        else sched.weekdays.push(v);
        chip.classList.toggle('active', sched.weekdays.includes(v));
        syncOptUi();
      });
    });
    const fortnightHint=()=>verb+' on each selected weekday of the '+(sched.weekParity===1?'second':'first')+' week, every fortnight.';
    box.querySelectorAll('.weekday-chip[data-wp]').forEach(chip=>{
      chip.addEventListener('click',()=>{
        sched.weekParity=+chip.dataset.wp;
        box.querySelectorAll('.weekday-chip[data-wp]').forEach(c=>c.classList.toggle('active',+c.dataset.wp===sched.weekParity));
        hint.textContent=fortnightHint();
      });
    });
    hint.textContent=p==='weekly'?verb+' on each selected weekday, every week.':fortnightHint();
  } else if(p==='monthly'){
    box.innerHTML=`<div class="sched-inline"><label>Day(s) of month ${gauge('dom','day of month')}</label><input class="txt-input" id="${boxId}_dom" value="${sched.daysOfMonth.join(', ')}" placeholder="e.g. 1 or 1, 15"/></div>`;
    $(boxId+'_dom').addEventListener('input',e=>{
      const arr=e.target.value.split(',').map(s=>parseInt(s.trim(),10)).filter(n=>n>=1&&n<=31);
      sched.daysOfMonth=arr.length?arr:[1];
      syncOptUi();
    });
    hint.textContent=verb+' on the closest trading day to each listed day, every month.';
  } else if(p==='quarterly'){
    if(![1,2,3].includes(sched.quarterStart)) sched.quarterStart=1;
    const qOpts=[
      {v:1,label:'Jan, Apr, Jul, Oct'},
      {v:2,label:'Feb, May, Aug, Nov'},
      {v:3,label:'Mar, Jun, Sep, Dec'}
    ];
    box.innerHTML=`<div class="sched-inline"><label>Months ${gauge('quarterStart','months')}</label>
      <select class="num-input" id="${boxId}_qs" style="max-width:160px">${qOpts.map(o=>`<option value="${o.v}" ${sched.quarterStart===o.v?'selected':''}>${o.label}</option>`).join('')}</select></div>
      <div class="sched-inline" style="margin-top:6px"><label>Day of month ${gauge('dom','day of month')}</label><input class="num-input" id="${boxId}_dom" type="number" min="1" max="31" value="${sched.dayOfMonth}"/></div>`;
    $(boxId+'_qs').addEventListener('change',e=>{ sched.quarterStart=parseInt(e.target.value,10)||1; renderScheduleBox(boxId,hintId,sched); });
    $(boxId+'_dom').addEventListener('input',e=>{ sched.dayOfMonth=Math.min(31,Math.max(1,parseInt(e.target.value,10)||1)); });
    hint.textContent=verb+' on that day in '+qOpts.find(o=>o.v===sched.quarterStart).label.replace(/,([^,]*)$/,' and$1')+'.';
  } else if(p==='yearly'){
    box.innerHTML=`<div class="sched-inline">
      <label>Month ${gauge('month','month')}</label>
      <select class="num-input" id="${boxId}_mon" style="max-width:90px">${MONTHS.map((m,i)=>`<option value="${i+1}" ${sched.month===i+1?'selected':''}>${m}</option>`).join('')}</select>
      <label>Day ${gauge('dom','day of month')}</label>
      <input class="num-input" id="${boxId}_dom" type="number" min="1" max="31" value="${sched.dayOfMonth}" style="max-width:70px"/>
    </div>`;
    $(boxId+'_mon').addEventListener('change',e=>{ sched.month=parseInt(e.target.value,10)||1; });
    $(boxId+'_dom').addEventListener('input',e=>{ sched.dayOfMonth=Math.min(31,Math.max(1,parseInt(e.target.value,10)||1)); });
    hint.textContent=onceLabel+' on the chosen month and day.';
  }
  syncOptUi();
}

/* ─── CONFIG INPUT BINDINGS (write to the active portfolio) ─── */
wireMoneyField($('topupAmount'),{maxDecimals:2},v=>{ const p=getActive(); if(p){ p.topup.amount=Math.max(0,v); renderPortfolioList(); updateSimBtnState(); } });
wireMoneyField($('topupYearlyInc'),{maxDecimals:2},v=>{ const p=getActive(); if(p) p.topup.yearlyIncrease=Math.max(0,v); });
/* The amount is per top-up, so moving the period rescales it: 5,000 a month is
   60,000 a year, and leaving the 5,000 alone would quietly cut the money going
   in by twelve. The schedule itself is rebuilt either way. */
$('topupPeriod').addEventListener('change',e=>{
  const p=getActive(); if(!p) return;
  const next=e.target.value;
  const conv=SharedFreq.convert(p.topup.amount, p.topupSched.period, next, 2);
  if(conv!==null){ p.topup.amount=conv; $('topupAmount').value=fmtMoneyVal(conv); }
  p.topupSched.period=next;
  renderScheduleBox('topupScheduleBox','topupScheduleHint',p.topupSched);
  renderPortfolioList();
});
$('rebalPeriod').addEventListener('change',e=>{ const p=getActive(); if(!p) return; p.rebalSched.period=e.target.value; renderScheduleBox('rebalScheduleBox','rebalScheduleHint',p.rebalSched); });
wireMoneyField($('rfRate'),{maxDecimals:2},v=>{ const p=getActive(); if(p) p.rf.rate=Math.max(0,v); });
$('rfTicker').addEventListener('change',e=>{ const p=getActive(); if(p) p.rf.ticker=(e.target.value||'').trim().toUpperCase(); });
wireMoneyField($('buyFee'),{maxDecimals:2},v=>{ const p=getActive(); if(p) p.rebal.buyFee=Math.max(0,v); });
wireMoneyField($('sellFee'),{maxDecimals:2},v=>{ const p=getActive(); if(p) p.rebal.sellFee=Math.max(0,v); });

document.querySelectorAll('input[name="rfMode"]').forEach(r=>{
  r.addEventListener('change',()=>{
    const ticker=r.value==='ticker';
    $('rfRateRow').style.display=ticker?'none':'';
    $('rfTickerRow').style.display=ticker?'':'none';
    document.querySelectorAll('#rfOptRate,#rfOptTicker').forEach(o=>o.classList.remove('selected'));
    r.closest('.radio-opt').classList.add('selected');
    const p=getActive(); if(p) p.rf.mode=r.value;
    syncOptUi();
  });
});
document.querySelectorAll('input[name="rebalMethod"]').forEach(r=>{
  r.addEventListener('change',()=>{
    document.querySelectorAll('[data-method]').forEach(o=>o.classList.remove('selected'));
    r.closest('[data-method]').classList.add('selected');
    const p=getActive(); if(p) p.rebal.method=r.value;
    refreshRebalPanels();
    setMethodCollapsed(true);   // picking a method collapses the list back down
    renderPortfolioList();
  });
});
// Collapse the long method list down to the chosen method, with a button to reopen it.
function setMethodCollapsed(collapsed){
  const list=$('methodList'), col=$('methodCollapsed'); if(!list||!col) return;
  const p=getActive(); const m=p?p.rebal.method:'towards-weight';
  if(collapsed){
    const nameEl=$('methodCollapsedName'), descEl=$('methodCollapsedDesc');
    if(nameEl) nameEl.textContent=METHOD_LABEL[m]||m;
    if(descEl) descEl.textContent=METHOD_DESC[m]||'';
    list.style.display='none'; col.style.display='';
  } else {
    list.style.display=''; col.style.display='none';
  }
}
{ const cb=$('changeMethodBtn'); if(cb) cb.addEventListener('click',()=>setMethodCollapsed(false)); }
document.querySelectorAll('input[name="cwTiming"]').forEach(r=>{
  r.addEventListener('change',()=>{
    document.querySelectorAll('[data-cwtiming]').forEach(o=>o.classList.remove('selected'));
    r.closest('[data-cwtiming]').classList.add('selected');
    $('rebalScheduleWrap').style.display=r.value==='schedule'?'':'none';
    const p=getActive(); if(p) p.rebal.cwTiming=r.value;
    syncOptUi();
  });
});
// Reserve (rule-trigger): one dropdown for the Risk-Free Account (cash) or a
// holding asset. "asset:<id>" values pick a holding asset; "cash" is the account.
{ const rs=$('reserveSelect'); if(rs) rs.addEventListener('change',e=>{
  const p=getActive(); if(!p) return;
  const v=e.target.value;
  if(v==='cash'){ p.rebal.reserveMode='cash'; }
  else { p.rebal.reserveMode='asset'; p.rebal.reserveAssetId=parseInt(v.split(':')[1],10); }
  populateReserveSelect();   // refresh the hint text
  renderTriggerTable();      // the reserve asset shows a "Reserve" tag instead of a trigger
}); }
{ const lb=$('lookbackMonths'); if(lb) lb.addEventListener('change',e=>{ const p=getActive(); if(p) p.rebal.lookbackMonths=parseInt(e.target.value,10)||6; }); }

/* ─── SCHEDULE INDEX GENERATION ─── */
function closestByDom(idxs, dates, targetDom){
  let best=idxs[0];
  for(const i of idxs){
    const day=parseInt(dates[i].slice(8,10),10);
    if(Math.abs(day-targetDom)<Math.abs(parseInt(dates[best].slice(8,10),10)-targetDom)) best=i;
  }
  return best;
}
function closestByDow(idxs, dates, targetDow){
  let best=idxs[0];
  for(const i of idxs){
    const dow=parseDate(dates[i]).getDay()||7, bd=parseDate(dates[best]).getDay()||7;
    if(Math.abs(dow-targetDow)<Math.abs(bd-targetDow)) best=i;
  }
  return best;
}
function getScheduleIndices(dates, sched){
  const res=new Set();
  const p=sched.period;
  if(p==='weekly'||p==='fortnightly'){
    const groups=new Map();
    dates.forEach((d,i)=>{ const k=weekKey(d); if(!groups.has(k))groups.set(k,[]); groups.get(k).push(i); });
    const wds=(sched.weekdays&&sched.weekdays.length)?sched.weekdays:[1];
    const parity=(sched.weekParity===1)?1:0;
    [...groups.values()].forEach((idxs,gi)=>{
      if(p==='fortnightly' && gi%2!==parity) return;
      wds.forEach(wd=>res.add(closestByDow(idxs,dates,wd)));
    });
  } else if(p==='monthly'){
    const months=new Map();
    dates.forEach((d,i)=>{ const ym=d.slice(0,7); if(!months.has(ym))months.set(ym,[]); months.get(ym).push(i); });
    const doms=(sched.daysOfMonth&&sched.daysOfMonth.length)?sched.daysOfMonth:[1];
    months.forEach(idxs=>doms.forEach(dom=>res.add(closestByDom(idxs,dates,dom))));
  } else if(p==='quarterly'){
    const months=new Map();
    dates.forEach((d,i)=>{ const ym=d.slice(0,7); if(!months.has(ym))months.set(ym,[]); months.get(ym).push(i); });
    const qStart=[1,2,3].includes(sched.quarterStart)?sched.quarterStart:1;
    months.forEach((idxs,ym)=>{ const m=parseInt(ym.slice(5,7),10); if(((m-1)%3)+1===qStart) res.add(closestByDom(idxs,dates,sched.dayOfMonth||1)); });
  } else if(p==='yearly'){
    const years=new Map();
    dates.forEach((d,i)=>{ const y=d.slice(0,4); if(!years.has(y))years.set(y,[]); years.get(y).push(i); });
    years.forEach(idxs=>{ const inMonth=idxs.filter(i=>parseInt(dates[i].slice(5,7),10)===(sched.month||1)); if(inMonth.length) res.add(closestByDom(inMonth,dates,sched.dayOfMonth||1)); });
  }
  return res;
}

/* ─── BUY / REBALANCE HELPERS (operate on a given asset set + state) ───
   Each takes an optional `wts` array (target weight % per asset, parallel to
   `assets`). It defaults to the static per-asset weights so the existing
   weight-based methods are unchanged, while the dynamic/rule-based methods pass
   targets they compute per event (momentum ranks, or a single triggered asset). */
// A missing, zero or negative quote is bad data, not a tradable price: skipping
// the asset for the day leaves the money in cash instead of buying Infinity units
// and turning every downstream number into Infinity/NaN.
function pxOk(a, i){ return Number.isFinite(a.px[i]) && a.px[i]>0; }
// Target weights are validated to sum to 100% before a run, but scale any other
// set back to 100% so the whole contribution is deployed rather than silently
// stranding the remainder in cash.
function normWeights(wts){
  const clean=wts.map(w=>(w>0?w:0));
  const sum=clean.reduce((s,w)=>s+w,0);
  if(sum<=0 || Math.abs(sum-100)<1e-9) return clean;
  return clean.map(w=>w*100/sum);
}
function investedValue(assets, state, i){ return assets.reduce((s,a)=>s+(pxOk(a,i)?state.units[a.id]*a.px[i]:0),0); }
function buyByWeights(assets, state, i, buyFee, wts){
  wts = normWeights(wts || assets.map(a=>a.weight||0));
  const cash=state.cash; if(cash<=0) return;
  assets.forEach((a,k)=>{
    const dollars=cash*((wts[k]||0)/100);
    if(dollars<=0 || !pxOk(a,i)) return;
    state.units[a.id]+=dollars*(1-buyFee)/a.px[i];
    state.fees+=dollars*buyFee;
    state.cash-=dollars;
  });
  if(state.cash<1e-9) state.cash=0;
}
function buyUnderweight(assets, state, i, buyFee, wts){
  wts = normWeights(wts || assets.map(a=>a.weight||0));
  const C=state.cash; if(C<=0) return;
  const total=investedValue(assets,state,i)+C;
  const deficits=assets.map((a,k)=>pxOk(a,i)?Math.max(0, total*((wts[k]||0)/100)-state.units[a.id]*a.px[i]):0);
  const sum=deficits.reduce((s,d)=>s+d,0);
  if(sum<=0) return;
  const scale=Math.min(1, C/sum);
  assets.forEach((a,k)=>{
    const spend=deficits[k]*scale;
    if(spend<=0) return;
    state.units[a.id]+=spend*(1-buyFee)/a.px[i];
    state.fees+=spend*buyFee;
    state.cash-=spend;
  });
  if(state.cash<1e-9) state.cash=0;
}
function fullRebalance(assets, state, i, buyFee, sellFee, wts){
  wts = normWeights(wts || assets.map(a=>a.weight||0));
  const T=state.cash+investedValue(assets,state,i);
  if(T<=0) return;
  // Sell overweight
  assets.forEach((a,k)=>{
    if(!pxOk(a,i)) return;
    const price=a.px[i], value=state.units[a.id]*price, target=T*((wts[k]||0)/100);
    if(value>target){
      const sellDollars=value-target;
      state.units[a.id]-=sellDollars/price;
      state.cash+=sellDollars*(1-sellFee);
      state.fees+=sellDollars*sellFee;
    }
  });
  // Buy underweight with whatever cash is available (scaled to avoid overspend)
  const buys=assets.map((a,k)=>{ if(!pxOk(a,i)) return 0; const value=state.units[a.id]*a.px[i], target=T*((wts[k]||0)/100); return Math.max(0,target-value); });
  const totalBuy=buys.reduce((s,b)=>s+b,0);
  if(totalBuy>0){
    const scale=Math.min(1, state.cash/totalBuy);
    assets.forEach((a,k)=>{ const spend=buys[k]*scale; if(spend<=0) return; state.units[a.id]+=spend*(1-buyFee)/a.px[i]; state.fees+=spend*buyFee; state.cash-=spend; });
  }
  if(state.cash<1e-9) state.cash=0;
}

/* ─── DYNAMIC-WEIGHT & RULE-BASED HELPERS ─────────────────────────────────────
   Momentum ranking and per-asset trigger signals for the two new methods. Both
   work off each asset's `a.px` (close prices aligned to the shared date axis)
   and the technical machinery shared with the single-asset tool (SharedTA). */
// Trailing return of asset over `lbDays` trading days ending at index i.
// Falls back to return-since-start while there isn't a full lookback yet.
function trailingReturn(px, i, lbDays){
  const j = Math.max(0, i - lbDays);
  const base = px[j];
  if(base==null || base<=0 || px[i]==null) return -Infinity;
  return px[i]/base - 1;
}
// Map per-rank target weights onto assets by trailing-return rank (best→rank 1).
// Returns a wts array parallel to `assets` (percent). Ties keep input order.
function momentumWeights(assets, i, lbDays, rankWeights){
  const order = assets.map((a,k)=>k).sort((x,y)=>
    trailingReturn(assets[y].px,i,lbDays) - trailingReturn(assets[x].px,i,lbDays));
  const wts = new Array(assets.length).fill(0);
  order.forEach((assetIdx, rank)=>{ wts[assetIdx] = rankWeights[rank]||0; });
  return wts;
}
// Pre-compute a boolean buy-signal array per asset for the rule-trigger method.
// Price-% triggers compare each day's price to its month/week open; technical
// triggers reuse SharedTA.buildTech on the asset's own price series.
function buildAssetTriggerSignals(assets, common, topupSet){
  return assets.map(a=>{
    const tr = a.trigger || {};
    const px = a.px, n = px.length;
    const period = tr.period || 'monthly';
    const eom = !!tr.eom;
    // "Invest at Top-up": no waiting. The asset deploys straight to its target
    // weight on every top-up, so its signal simply mirrors the top-up schedule.
    if(tr.type==='at-topup'){
      const sig=new Array(n).fill(false);
      if(topupSet){ for(let i=0;i<n;i++){ if(topupSet.has(i)) sig[i]=true; } }
      return sig;
    }
    // Raw daily condition: technical signal, or a % move measured from the trigger's
    // reference anchor (the period open, or a rolling previous top / bottom).
    // The `ref` and `lookback` coercions are spelled out here rather than calling
    // trigRef/trigLookback so this function stands alone, which is what lets the audit
    // harness lift it off the page and run it beside its own copy.
    const isTech = !!(tr.type && tr.type.indexOf('tech-')===0);
    const ref = isTech ? 'period' : ((tr.ref==='top' || tr.ref==='bottom') ? tr.ref : 'period');
    let raw;
    if(isTech){
      raw = SharedTA.buildTech(px, tr.type, tr.tech||{}).signal;
    } else {
      raw = new Array(n).fill(false);
      const pct = (tr.pct!=null?tr.pct:10)/100;
      const dir = tr.direction || 'drop';
      if(ref==='period'){
        let curKey=null, openPx=null;
        for(let i=0;i<n;i++){
          const k = SharedTA.periodKey(common[i], period);
          if(k!==curKey){ curKey=k; openPx=px[i]; }
          // A missing or non-positive quote (the open or today's) is not a move.
          if(!(openPx>0) || !(Number.isFinite(px[i]) && px[i]>0)) continue;
          const move = px[i]/openPx - 1;
          raw[i] = dir==='rise' ? (move >= pct) : (move <= -pct);
        }
      } else {
        // Previous top / bottom: the anchor is the highest (top) or lowest (bottom)
        // usable close among the `lookback` bars ending on the bar BEFORE the day being
        // tested. Excluding the day itself is what keeps both directions meaningful -
        // against a running high that already includes today, "rises above the previous
        // top" could never be true - and it keeps the rule causal, since the anchor only
        // ever reads days that have already happened. Near the start of the series the
        // window is simply shorter, the way trailingReturn falls back to return-since-start.
        // Because the window rolls, the anchor follows the price: a fall drags the previous
        // top down behind it until the move no longer clears the threshold, which is what
        // takes the place of a firing bucket here.
        const lbv = parseInt(tr.lookback, 10);
        const lb = (isNaN(lbv) || lbv<1) ? 60 : lbv;
        for(let i=1;i<n;i++){
          const q=px[i];
          if(!(Number.isFinite(q) && q>0)) continue;
          let ext=null;
          for(let j=Math.max(0,i-lb); j<i; j++){
            const r=px[j];
            if(!(Number.isFinite(r) && r>0)) continue;
            ext = (ext==null) ? r : (ref==='top' ? Math.max(ext,r) : Math.min(ext,r));
          }
          if(ext==null) continue;
          const move = q/ext - 1;
          raw[i] = dir==='rise' ? (move >= pct) : (move <= -pct);
        }
      }
    }
    // A rolling top/bottom anchor keeps no calendar: its lookback window is the brake, so
    // the condition itself is the signal and it deploys on every day the move holds.
    if(ref!=='period') return raw;
    // Reduce to one fire per period: the first day the condition is met, or the
    // period's last trading day when "Invest at End of …" is on and it never met.
    // Mirrors the single-asset tool's periodSignalDates so behaviour matches.
    const sig = new Array(n).fill(false);
    const groups = new Map();
    for(let i=0;i<n;i++){ const k=SharedTA.periodKey(common[i], period); if(!groups.has(k)) groups.set(k,[]); groups.get(k).push(i); }
    groups.forEach(idxs=>{
      let picked=-1;
      for(const i of idxs){ if(raw[i]){ picked=i; break; } }
      if(picked>=0) sig[picked]=true;
      else if(eom) sig[idxs[idxs.length-1]]=true;
    });
    return sig;
  });
}

// Deploy the reserve into the assets whose trigger fired on day i, moving each
// toward its target weight of total portfolio value. The reserve is either plain
// cash or a designated holding asset (sold to fund the buys, net of the sell fee).
function deployTriggered(assets, state, i, triggeredIdx, buyFee, sellFee, reserveIdx){
  if(!triggeredIdx.length) return;
  const T=state.cash+investedValue(assets,state,i);
  if(T<=0) return;
  // Targets read through normWeights, as every other method's do, so weights the
  // run accepted within its 0.5% tolerance are scaled to 100% rather than used raw.
  const wts=normWeights(assets.map(a=>a.weight||0));
  const buys={}; let need=0;
  triggeredIdx.forEach(k=>{
    const a=assets[k];
    if(!pxOk(a,i)) return;
    const def=Math.max(0, T*(wts[k]/100) - state.units[a.id]*a.px[i]);
    if(def>0){ buys[k]=def; need+=def; }
  });
  if(need<=0) return;
  // If the reserve is a holding asset, liquidate just enough of it (grossed up
  // for the sell fee) so cash can cover the buys.
  if(reserveIdx!=null && reserveIdx>=0 && assets[reserveIdx] && pxOk(assets[reserveIdx],i)){
    const r=assets[reserveIdx];
    const shortfall=Math.max(0, need - state.cash);
    if(shortfall>0 && sellFee<1){
      const wantValue=shortfall/(1-sellFee);
      const haveValue=state.units[r.id]*r.px[i];
      const sellValue=Math.min(wantValue, haveValue);
      state.units[r.id]-=sellValue/r.px[i];
      state.cash+=sellValue*(1-sellFee);
      state.fees+=sellValue*sellFee;
    }
  }
  const scale=Math.min(1, state.cash/need);
  triggeredIdx.forEach(k=>{
    const spend=(buys[k]||0)*scale; if(spend<=0) return;
    const a=assets[k];
    state.units[a.id]+=spend*(1-buyFee)/a.px[i];
    state.fees+=spend*buyFee;
    state.cash-=spend;
  });
  if(state.cash<1e-9) state.cash=0;
}

/* ─── SIMULATE A SINGLE PORTFOLIO OVER THE COMMON AXIS ─── */
// `exec` (Settings: Trade at) separates deciding from trading. Every schedule,
// trigger and rebalance decides on a day's close; the whole event (the top-up
// arriving, the buys and sells it starts) then happens on the fill day at the
// fill prices of SharedTA.execPlan: that close, the next day's open or the next
// day's close. Ranks and signals are read on the decision day; the orders are
// sized at the prices they fill at. Rows always value the holdings at the close.
function simulatePortfolio(p, assets, common, rfPx, exec){
  const method=p.rebal.method, cwTiming=p.rebal.cwTiming;
  const buyFee=(p.rebal.buyFee||0)/100, sellFee=(p.rebal.sellFee||0)/100;
  const baseAmount=p.topup.amount||0;
  const yinc=(p.topup.yearlyIncrease||0)/100;
  const startStr=common[0], n=common.length;
  const rfMode=p.rf.mode, rfRate=p.rf.rate||0;
  const rfDayFactor=Math.pow(1+rfRate/100, 1/252);
  const topupSet=getScheduleIndices(common, p.topupSched);
  let rebalSet=new Set();
  if(method==='constant-weight' && cwTiming==='schedule') rebalSet=getScheduleIndices(common, p.rebalSched);

  // ── Fills: the same assets, priced at what an order executing that day pays ──
  const plans=assets.map(a=>SharedTA.execPlan(a.px, a.ohlc && a.ohlc.o, exec));
  const lag=plans.length ? plans[0].lag : 0;
  const X=assets.map((a,k)=>Object.assign({}, a, {px:plans[k].fill}));

  // ── Dynamic-weight (momentum rank) pre-compute ──
  const lbDays=Math.max(1, Math.round((p.rebal.lookbackMonths||6)*21));
  let rankWeights=(p.rebal.rankWeights&&p.rebal.rankWeights.length)?p.rebal.rankWeights.slice():assets.map(()=>100/assets.length);
  while(rankWeights.length<assets.length) rankWeights.push(0);  // unranked tail → 0%
  const dynWts=d=>momentumWeights(assets,d,lbDays,rankWeights);   // ranked on the decision day's closes

  // ── Rule-based (trigger) pre-compute ──
  const isRule=method==='rule-trigger';
  const reserveIdx=(isRule && p.rebal.reserveMode==='asset') ? assets.findIndex(a=>a.id===p.rebal.reserveAssetId) : -1;
  const triggerSig=isRule ? buildAssetTriggerSignals(assets, common, topupSet) : null;
  const reserveOnlyWts=(reserveIdx>=0) ? assets.map((a,k)=>k===reserveIdx?100:0) : null;
  const firedOn=d=>{ const f=[]; if(isRule) for(let k=0;k<assets.length;k++){ if(k!==reserveIdx && triggerSig[k] && triggerSig[k][d]) f.push(k); } return f; };

  // fees and interest run alongside cash and units so every row closes:
  // total = cumTopup + interest - fees + (market gain on the holdings).
  const state={cash:0, units:{}, fees:0, interest:0};
  assets.forEach(a=>state.units[a.id]=0);
  const rows=[]; let cumTopup=0, openProxied=0;
  for(let i=0;i<n;i++){
    // Snapshot holdings before the day's buying/selling so we can flag, per asset,
    // which ones were actually bought today (units increased). Each method/trigger
    // buys different assets on different days, so the buy markers are per-asset.
    const unitsBefore={};
    assets.forEach(a=>unitsBefore[a.id]=state.units[a.id]);
    if(i>0){ const c0=state.cash; state.cash *= (rfMode==='ticker' && rfPx ? (rfPx[i]/rfPx[i-1]) : rfDayFactor); state.interest+=state.cash-c0; }
    const d=i-lag;                       // the decision this day's orders carry out
    const topup=d>=0 && topupSet.has(d);
    if(topup){
      // Each top-up compounds the base amount by the yearly increase, stepping
      // up once per full year elapsed since the first day of the simulation.
      const amount = yinc ? baseAmount*Math.pow(1+yinc, Math.max(0,Math.floor((parseDate(common[i])-parseDate(startStr))/(365.25*86400000)))) : baseAmount;
      state.cash+=amount; cumTopup+=amount;
      if(method==='constant-allocation') buyByWeights(X,state,i,buyFee);
      else if(method==='towards-weight') buyUnderweight(X,state,i,buyFee);
      else if(method==='constant-weight'){
        // At-top-up timing rebalances on every contribution: deploy the fresh cash
        // into underweight assets and trim overweight ones back to target in one
        // pass, so the new money does the buying and minimises selling fees.
        // Separate-schedule timing instead parks the top-up in the Risk-Free
        // Account; it sits there earning the risk-free rate until the next
        // scheduled rebalance deploys it (buy underweight + sell overweight) at once.
        if(cwTiming==='at-topup'){ buyUnderweight(X,state,i,buyFee); fullRebalance(X,state,i,buyFee,sellFee); }
        // else: leave the contribution in the reserve until the scheduled rebalance.
      }
      else if(method==='dynamic-momentum'){
        // Trend Following deploys the fresh top-up by rank, exactly like Constant
        // Allocation but with weights assigned to momentum ranks rather than fixed
        // assets. No selling/rebalancing: the contribution alone is split by rank.
        buyByWeights(X,state,i,buyFee,dynWts(d));
      }
      else if(isRule && reserveOnlyWts){
        // Reserve is a holding asset: park the fresh cash in it immediately.
        buyByWeights(X,state,i,buyFee,reserveOnlyWts);
      }
      // rule-trigger with cash reserve: leave the top-up as cash (it compounds
      // at the risk-free rate) until a trigger deploys it below.
    }
    // Rule-based deployment runs every day, not just on top-up days.
    let firedToday=false;
    if(isRule && d>=0){
      const fired=firedOn(d);
      if(fired.length){ deployTriggered(X,state,i,fired,buyFee,sellFee,reserveIdx); firedToday=true; }
    }
    const rebal=d>=0 && rebalSet.has(d);
    if(rebal) fullRebalance(X,state,i,buyFee,sellFee);
    // Tag each day with the events that occurred, so the Detailed Breakdown can show
    // the start, every top-up / rebalance / trigger deployment, and the final day.
    const ev=[];
    if(topup) ev.push('Top-up');
    if(firedToday) ev.push('Trigger');
    if(rebal) ev.push('Rebalance');
    const assetVals={}; let invested=0;
    const bought=[];
    assets.forEach((a,k)=>{
      const v=pxOk(a,i)?state.units[a.id]*a.px[i]:0; assetVals[a.id]=v; invested+=v;
      if(state.units[a.id] > unitsBefore[a.id]+1e-12) bought.push(a.id);
      if(Math.abs(state.units[a.id]-unitsBefore[a.id])>1e-12 && plans[k].proxy[i]) openProxied++;
    });
    rows.push({date:common[i], decided:(ev.length && lag)?common[d]:(ev.length?common[i]:''), cash:state.cash, assetVals, units:Object.assign({}, state.units), invested, total:state.cash+invested, cumTopup,
      fees:state.fees, interest:state.interest, event:ev.join(' + '), bought});
  }
  // Decisions on the last day(s) that a next-day fill never reached.
  let unfilled=0;
  for(let d=Math.max(0,n-lag); d<n; d++) if(topupSet.has(d) || rebalSet.has(d) || firedOn(d).length) unfilled++;
  rows.openProxied=openProxied; rows.unfilled=unfilled; rows.exec=plans.length?plans[0].mode:exec;
  return rows;
}

/* ─── TODAY'S MONEY ───
   A portfolio in the money of its first day (Adjust for Inflation). D[i] is
   what a unit of money on day i buys in first-day money, CPI(first) / CPI(day i).
   What is held (cash, each asset, the total) is worth D[i] of itself on each
   day; what flows (top-ups, fees, interest) is counted at the D of its own day
   and summed, so money paid in is never revalued afterwards. Units do not
   change. Pure on (res, D), so the audit harness can lift it off the page. */
function realRun(res, D){
  const rows=res.rows;
  if(!D || D.length!==rows.length) return res;
  let top=0, fee=0, int=0;
  const out=rows.map((r,i)=>{
    const p=i>0 ? rows[i-1] : null, d=D[i];
    top+=(r.cumTopup-(p?p.cumTopup:0))*d;
    fee+=(r.fees-(p?p.fees:0))*d;
    int+=(r.interest-(p?p.interest:0))*d;
    const assetVals={};
    Object.keys(r.assetVals).forEach(k=>{ assetVals[k]=r.assetVals[k]*d; });
    return Object.assign({}, r, { cash:r.cash*d, assetVals, invested:r.invested*d, total:r.total*d, cumTopup:top, fees:fee, interest:int });
  });
  ['openProxied','unfilled','exec'].forEach(k=>{ if(k in rows) out[k]=rows[k]; });
  const scale=a=>Array.isArray(a) && a.length===D.length ? a.map((v,i)=>v==null ? v : v*D[i]) : a;
  return Object.assign({}, res, { rows:out, rfPx:scale(res.rfPx),
    assets:(res.assets||[]).map(a=>Object.assign({}, a, { px:scale(a.px), pxRaw:a.px,
      ohlc:a.ohlc ? { o:scale(a.ohlc.o), h:scale(a.ohlc.h), l:scale(a.ohlc.l) } : a.ohlc })),
    raw:res, defl:D, real:true });
}
// One set of deflators per axis and CPI series: every portfolio shares them.
let deflKept={ key:'', D:null };
function deflatorsFor(dates){
  if(!dates.length) return null;
  const area=inflationAreaNow(), info=DcaMoney.cpiInfo(area)||{};
  const key=[area, info.src, info.last, dates[0], dates[dates.length-1], dates.length].join('|');
  if(deflKept.key!==key) deflKept={ key, D:DcaMoney.deflators(area, dates) };
  return deflKept.D;
}
// What the board reads: each portfolio as simulated, or in the first day's money.
function moneyView(res){
  if(!showReal || !DcaMoney.hasCpi(inflationAreaNow()) || !res.rows || !res.rows.length) return res;
  return realRun(res, deflatorsFor(res.rows.map(r=>r.date)));
}
function setResults(list){ simRaw=list; simResults=list.map(moneyView); }

/* ─── OPTIMISE: WHAT CAN BE SWEPT, AND HOW ─────────────────────────────────────
   Optimise mode runs ONE portfolio many times, sweeping up to two of its settings
   over a range, so a reader can see how the result moves with them and where it
   peaks. A setting qualifies only when changing it changes nothing else on the
   form, so every tested value is a plan the reader could have typed in, with no
   field quietly appearing, vanishing or being filled with a guess:

     - plain numbers: the top-up amount and its yearly increase, the risk-free
       rate, both fees, and every number a deploy trigger reads;
     - fixed lists: the momentum lookback, a trigger's Frequency, its
       From anchor within its own family (Month or Week open, or Previous top or
       bottom, the two that share a lookback), and the top-up and rebalance
       schedules (period, day of month, weekday, fortnight week, quarter months,
       month);
     - weights, whose knock-on is contained: they have to add up to 100%, so a
       swept weight hands its change to a slack, one named member or all the
       others in equal shares (see applyWeightGroup). The target weights and the
       rank weights are each one group, swept from one gauge on the table's
       heading: up to two members and one slack they all share (OPT_GROUPS).

   The top-up period carries one contained knock-on as well, the one the form
   applies when the period is switched by hand: the amount per top-up follows it,
   so each year's money stays the same. Each period then reads its own day
   settings, as the schedule box shows them when that period is picked.

   Left out on purpose: the method, Rebalance Timing, the reserve, the risk-free
   mode and ticker, a trigger's type and direction (each swaps the fields around
   it), Trade at, the seed and the dates.

   Every spec is built from the portfolio as it stands, so `optSpec` returning
   null means "not sweepable here" (a weight under a weight-free method, a
   trigger number under another trigger type), and a swept setting that stops
   qualifying is dropped (pruneOptVars). */
const OPT_MAX_VARS = 2;
const OPT_MAX_STEPS = 50;      // values per swept setting
const OPT_MAX_RUNS = 625;      // runs per optimisation, 25 x 25 at the most
const OPT_ICON = '<svg class="tico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.3 18.4a8 8 0 1 1 11.4 0"/><path d="M12 13.4 8.6 9.3"/><circle cx="12" cy="13.6" r="1.35"/></svg>';
const OPT_PERIODS = [
  {v:'weekly', l:'Weekly'}, {v:'fortnightly', l:'Fortnightly'}, {v:'monthly', l:'Monthly'},
  {v:'quarterly', l:'Quarterly'}, {v:'yearly', l:'Yearly'}
];
const OPT_QUARTERS = [{v:1, l:'Jan, Apr, Jul, Oct'}, {v:2, l:'Feb, May, Aug, Nov'}, {v:3, l:'Mar, Jun, Sep, Dec'}];
const OPT_EXEC = [{v:'close', l:"Same day's close"}, {v:'next-open', l:"Next day's open"}, {v:'next-close', l:"Next day's close"}];
// The trigger numbers a deploy trigger reads, keyed as in trigger.tech, with the
// trigger types that show each one and the bounds its field carries.
const OPT_TECH = {
  rsiPeriod:    {label:'RSI period',           types:['tech-rsi'],                        min:2,   max:100, int:true, unit:'days'},
  rsiOversold:  {label:'oversold level',       types:['tech-rsi'],                        min:1,   max:99,  int:true, unit:'', spread:15},
  fastMaLen:    {label:'fast MA length',       types:['tech-ma-cross'],                   min:1,   max:400, int:true, unit:'days'},
  slowMaLen:    {label:'slow MA length',       types:['tech-ma-cross'],                   min:1,   max:400, int:true, unit:'days'},
  bbPeriod:     {label:'Bollinger MA period',  types:['tech-bollinger'],                  min:2,   max:200, int:true, unit:'days'},
  bbStd:        {label:'Bollinger deviations', types:['tech-bollinger'],                  min:0.5, max:5,   dp:1,     unit:'×', spread:1},
  macdFast:     {label:'MACD fast EMA',        types:['tech-macd-cross','tech-macd-hist'], min:1,   max:100, int:true, unit:'days'},
  macdSlow:     {label:'MACD slow EMA',        types:['tech-macd-cross','tech-macd-hist'], min:1,   max:200, int:true, unit:'days'},
  macdSignal:   {label:'MACD signal EMA',      types:['tech-macd-cross','tech-macd-hist'], min:1,   max:100, int:true, unit:'days'},
  adxPeriod:    {label:'ADX period',           types:['tech-adx'],                        min:2,   max:100, int:true, unit:'days'},
  adxThreshold: {label:'ADX threshold',        types:['tech-adx'],                        min:1,   max:100, int:true, unit:'', spread:15}
};

function optClamp(v, lo, hi){ return Math.min(hi, Math.max(lo, v)); }
function optRound(v, spec){ return spec.int ? Math.round(v) : +(+v).toFixed(spec.dp==null ? 2 : spec.dp); }
// A range around the value the field holds now: half to one and a half times it
// for a size, a fixed spread for a level, the field's own bounds either way.
function optAround(spec, base, steps){
  let a, b;
  if(spec.spread){ a=base-spec.spread; b=base+spec.spread; }
  else if(base>0){ a=base/2; b=base*1.5; if(spec.int && b-a<4){ a=base-2; b=base+2; } }
  else { a=spec.min; b=spec.min+10; }
  a=optRound(optClamp(a, spec.min, spec.max), spec); b=optRound(optClamp(b, spec.min, spec.max), spec);
  if(b<=a) b=optRound(optClamp(a+(spec.int?4:1), spec.min, spec.max), spec);
  return {start:a, end:b, steps: spec.int ? Math.min(steps||11, b-a+1) : (steps||11)};
}
function optFmtNum(spec, v){
  const n=Number(v);
  if(spec.unit==='money') return fmt.currency(n);
  const s=spec.int ? String(Math.round(n)) : String(+n.toFixed(spec.dp==null ? 2 : spec.dp));
  if(spec.unit==='%' || spec.unit==='%/yr') return s+'%';
  if(spec.unit==='bars') return s+(Math.round(n)===1?' bar':' bars');
  if(spec.unit==='days') return s+(Math.round(n)===1?' day':' days');
  if(spec.unit==='×') return s+'×';
  return s;
}
function optSchedOf(p, which){ return which==='rebalSched' ? p.rebalSched : p.topupSched; }

// The spec of one sweepable setting of portfolio `p`, or null when that setting
// is not sweepable on `p` as it stands. A key names the setting:
//   topup.amount, topup.yearlyIncrease, rf.rate, rebal.buyFee, rebal.sellFee,
//   rebal.lookbackMonths,
//   topupSched.<f> and rebalSched.<f> for f in period, dom, weekday, parity,
//     quarterStart, month,
//   weight:<assetId>, rank:<index>,
//   trig:<assetId>:<f> for f in pct, lookback, from, freq or an OPT_TECH key.
function optSpec(key, p){
  if(!p || typeof key!=='string') return null;
  const method=p.rebal.method;
  const num=o=>Object.assign({key, kind:'num', dp:2, steps:11, fmt(v){ return optFmtNum(this, v); }}, o);
  const list=o=>Object.assign({key, kind:'list', fmt(v){ const x=this.options.find(q=>String(q.v)===String(v)); return x ? x.l : String(v); }}, o);
  switch(key){
    case 'topup.amount': return num({label:'Amount per top-up', unit:'money', min:1, max:1e11,
      get:q=>q.topup.amount||0, apply:(x,v)=>{ x.p.topup.amount=v; }});
    case 'topup.yearlyIncrease': return num({label:'Yearly increase', unit:'%/yr', min:0, max:100,
      get:q=>q.topup.yearlyIncrease||0, apply:(x,v)=>{ x.p.topup.yearlyIncrease=v; },
      def:b=>({start:0, end:Math.max(10, Math.ceil(b*2)), steps:11})});
    case 'rf.rate': if(p.rf.mode==='ticker') return null;
      return num({label:'Risk-free rate', unit:'%/yr', min:0, max:30,
        get:q=>q.rf.rate||0, apply:(x,v)=>{ x.p.rf.rate=v; },
        def:b=>({start:0, end:Math.max(6, Math.ceil(b*2)), steps:13})});
    case 'rebal.buyFee': case 'rebal.sellFee': {
      const f=key.slice(6);
      return num({label:f==='buyFee'?'Buying fee':'Selling fee', unit:'%', min:0, max:10,
        get:q=>q.rebal[f]||0, apply:(x,v)=>{ x.p.rebal[f]=v; },
        def:b=>({start:0, end:Math.max(1, optRound(b*4, {dp:2})), steps:11})});
    }
    case 'rebal.lookbackMonths': if(method!=='dynamic-momentum') return null;
      return list({label:'Momentum lookback', options:[{v:1,l:'1 month'},{v:3,l:'3 months'},{v:6,l:'6 months'},{v:12,l:'12 months'}],
        get:q=>q.rebal.lookbackMonths||6, apply:(x,v)=>{ x.p.rebal.lookbackMonths=v; }});
  }
  let m=/^(topupSched|rebalSched)\.(period|dom|weekday|parity|quarterStart|month)$/.exec(key);
  if(m){
    const which=m[1], f=m[2], isRebal=which==='rebalSched';
    if(isRebal && !(method==='constant-weight' && p.rebal.cwTiming==='schedule')) return null;
    const s=optSchedOf(p, which), per=s.period, word=isRebal?'Rebalance':'Top-up';
    const sch=x=>optSchedOf(x.p, which);
    if(f==='period') return list({label:word+' period', options:OPT_PERIODS, late:true,
      get:()=>per,
      // The amount is per top-up, so it follows the period as it does when the
      // period is switched by hand: each year's money stays the same.
      apply:(x,v)=>{
        const s2=sch(x);
        if(!isRebal){ const c=SharedFreq.convert(x.p.topup.amount, s2.period, v, 2); if(c!==null) x.p.topup.amount=c; }
        s2.period=v;
      }});
    if(f==='dom'){
      // Monthly reads a list of days; only a single day is one setting to sweep.
      if(per==='monthly' ? (s.daysOfMonth||[]).length!==1 : (per!=='quarterly' && per!=='yearly')) return null;
      return num({label:word+' day of month', unit:'', min:1, max:31, int:true,
        get:()=>per==='monthly' ? s.daysOfMonth[0] : (s.dayOfMonth||1),
        apply:(x,v)=>{ const s2=sch(x); if(s2.period==='monthly') s2.daysOfMonth=[v]; else s2.dayOfMonth=v; },
        def:()=>({start:1, end:28, steps:28})});
    }
    if(f==='weekday'){
      if(!(per==='weekly'||per==='fortnightly') || (s.weekdays||[]).length!==1) return null;
      return list({label:word+' weekday', options:WEEKDAYS.slice(0,5).map((l,i)=>({v:i+1, l})),
        get:()=>s.weekdays[0], apply:(x,v)=>{ sch(x).weekdays=[v]; }});
    }
    if(f==='parity'){ if(per!=='fortnightly') return null;
      return list({label:word+' week', options:[{v:0,l:'First week'},{v:1,l:'Second week'}],
        get:()=>s.weekParity===1?1:0, apply:(x,v)=>{ sch(x).weekParity=v; }}); }
    if(f==='quarterStart'){ if(per!=='quarterly') return null;
      return list({label:word+' months', options:OPT_QUARTERS,
        get:()=>[1,2,3].includes(s.quarterStart)?s.quarterStart:1, apply:(x,v)=>{ sch(x).quarterStart=v; }}); }
    if(f==='month'){ if(per!=='yearly') return null;
      return list({label:word+' month', options:MONTHS.map((l,i)=>({v:i+1, l})),
        get:()=>s.month||1, apply:(x,v)=>{ sch(x).month=v; }}); }
    return null;
  }
  m=/^(weight|rank):(\d+)$/.exec(key);
  if(m){
    const n=p.assets.length, id=+m[2];
    if(n<2) return null;
    if(m[1]==='weight'){
      const a=p.assets.find(b=>b.id===id);
      if(!a || !methodNeedsWeights(method)) return null;
      return num({label:a.name+' weight', unit:'%', min:0, max:100, int:true, group:'weight', member:id,
        get:()=>a.weight||0, def:()=>({start:0, end:100, steps:11, slack:'even'})});
    }
    if(method!=='dynamic-momentum' || id>=n) return null;
    return num({label:'Rank '+(id+1)+' weight', unit:'%', min:0, max:100, int:true, group:'rank', member:id,
      get:q=>optRankBase(q)[id], def:()=>({start:0, end:100, steps:11, slack:'even'})});
  }
  m=/^trig:(\d+):(\w+)$/.exec(key);
  if(m){
    if(method!=='rule-trigger') return null;
    const id=+m[1], f=m[2], a=p.assets.find(b=>b.id===id);
    if(!a || (p.rebal.reserveMode==='asset' && p.rebal.reserveAssetId===id)) return null;
    const tr=a.trigger||makeDefaultTrigger(), type=tr.type||'pct', isPct=type==='pct', ref=trigRef(tr);
    const trig=x=>{ const b=x.assets.find(q=>q.id===id); return b ? b.trigger : null; };
    if(f==='pct'){ if(!isPct) return null;
      return num({label:a.name+(tr.direction==='rise'?' rises by':' falls by'), unit:'%', min:0.1, max:100, dp:1,
        get:()=>tr.pct!=null?tr.pct:10, apply:(x,v)=>{ const t=trig(x); if(t) t.pct=v; }}); }
    if(f==='lookback'){ if(!isPct || ref==='period') return null;
      return num({label:a.name+' lookback', unit:'bars', min:1, max:1000, int:true,
        get:()=>trigLookback(tr), apply:(x,v)=>{ const t=trig(x); if(t) t.lookback=v; }}); }
    if(f==='from'){ if(!isPct) return null;
      // Only within its own family: the two calendar anchors share the End of
      // period fallback, the two rolling ones share the lookback.
      const cal=ref==='period';
      return list({label:a.name+' from',
        options: cal ? [{v:'monthly',l:'Month open'},{v:'weekly',l:'Week open'}] : [{v:'top',l:'Previous top'},{v:'bottom',l:'Previous bottom'}],
        get:()=>cal ? (tr.period==='weekly'?'weekly':'monthly') : ref,
        apply:(x,v)=>{ const t=trig(x); if(!t) return; if(cal){ t.ref='period'; t.period=v; } else t.ref=v; }}); }
    if(f==='freq'){ if(type.indexOf('tech-')!==0) return null;
      return list({label:a.name+' frequency', options:[{v:'monthly',l:'Monthly'},{v:'weekly',l:'Weekly'}],
        get:()=>tr.period==='weekly'?'weekly':'monthly', apply:(x,v)=>{ const t=trig(x); if(t) t.period=v; }}); }
    const meta=OPT_TECH[f];
    if(!meta || !meta.types.includes(type)) return null;
    return num({label:a.name+' '+meta.label, unit:meta.unit, min:meta.min, max:meta.max, int:!!meta.int, dp:meta.dp==null?2:meta.dp, spread:meta.spread,
      get:()=>{ const t=tr.tech||{}; return t[f]!=null ? t[f] : TRIGGER_TECH_DEFAULTS[f]; },
      apply:(x,v)=>{ const t=trig(x); if(t){ t.tech=t.tech||{}; t.tech[f]=v; } }});
  }
  return null;
}
// The range a setting opens on the first time it is picked.
function optDefaultRange(spec, p){
  if(spec.kind==='list') return {start:spec.options[0].v, end:spec.options[spec.options.length-1].v, steps:spec.options.length, pick:spec.options.map(o=>o.v)};
  const base=Number(spec.get(p))||0;
  const r=spec.def ? spec.def(base) : optAround(spec, base, spec.steps);
  return Object.assign({steps:11}, r);
}
// Rank weights as the engine reads them: one per asset, an equal split when the
// table has never been filled.
function optRankBase(p){
  const n=p.assets.length;
  let rw=(p.rebal.rankWeights && p.rebal.rankWeights.length) ? p.rebal.rankWeights.slice() : p.assets.map(()=>100/n);
  rw=rw.slice(0, n); while(rw.length<n) rw.push(0);
  return rw;
}
// Two settings that cannot be swept together: a schedule's period and one of its
// days, because each period reads different days. '' when there is no clash.
function optClash(key, vars){
  const g=k=>{ const m=/^(topupSched|rebalSched)\.(\w+)$/.exec(k); return m ? {s:m[1], period:m[2]==='period'} : null; };
  const a=g(key); if(!a) return '';
  const other=vars.find(v=>{ if(v.key===key) return false; const b=g(v.key); return b && b.s===a.s && (a.period || b.period); });
  if(!other) return '';
  return a.period ? 'The period decides which days apply, so it cannot be swept with a day setting. Remove that first.'
                  : 'The period is already swept, and it decides which days apply. Remove it first.';
}

// Weights are swept as a group, from one gauge on the table's heading whose
// key is the group's name. Its members are the weight:<id> or rank:<index>
// settings, so a saved sweep names them as it always did, and every member
// hands its change to the one slack the group shares: two slacks would make a
// mix depend on which weight was picked first. One member always stays out of
// the sweep, so there is someone to take up the difference.
const OPT_GROUPS = {
  weight:{label:'Target Weights', noun:'asset'},
  rank:  {label:'Rank Weights',   noun:'rank'}
};
function optGroupOfKey(key){ const m=/^(weight|rank)(:\d+)?$/.exec(key||''); return m ? m[1] : null; }
// The members `p` offers, in the table's order: [{key, m, name}], m being what
// a slack names (an asset id, or a rank's index). Empty when the group is not
// sweepable on `p` (a method without those weights, a single asset).
function optGroupMembers(group, p){
  if(!p) return [];
  return p.assets.map((a,i)=>group==='weight' ? {key:'weight:'+a.id, m:a.id, name:a.name} : {key:'rank:'+i, m:i, name:'Rank '+(i+1)})
    .filter(x=>optSpec(x.key, p));
}
function optGroupVars(group, vars){ return (vars||optVars).filter(v=>optGroupOfKey(v.key)===group); }
function optGroupSlack(group){ const v=optGroupVars(group)[0]; return v && v.slack!=null ? v.slack : 'even'; }
// How many members the group may sweep now: two settings in all, one member left out.
function optGroupRoom(group, p){
  return Math.min(OPT_MAX_VARS-(optVars.length-optGroupVars(group).length), optGroupMembers(group, p).length-1);
}

// The values a swept setting takes, in order, as they are run: a list setting
// runs the options picked, in the list's order (a range saved before picking
// existed, with only Start and End, runs every option between them), a number runs `steps` evenly spaced
// values, each rounded to the precision its field takes (whole percents for a
// weight, tenths for a trigger's move), so every value that ran is one a reader
// could type, and never twice.
function optValues(spec, vr){
  if(!spec || !vr) return [];
  if(spec.kind==='list'){
    const vals=spec.options.map(o=>o.v);
    if(Array.isArray(vr.pick)){ const want=new Set(vr.pick.map(String)); return vals.filter(x=>want.has(String(x))); }
    let a=vals.findIndex(x=>String(x)===String(vr.start)), b=vals.findIndex(x=>String(x)===String(vr.end));
    if(a<0 || b<0) return [];
    if(a>b){ const t=a; a=b; b=t; }
    return vals.slice(a, b+1);
  }
  let a=Number(vr.start), b=Number(vr.end);
  if(!isFinite(a) || !isFinite(b)) return [];
  a=optClamp(a, spec.min, spec.max); b=optClamp(b, spec.min, spec.max);
  if(a>b){ const t=a; a=b; b=t; }
  const n=Math.max(2, Math.min(OPT_MAX_STEPS, Math.round(Number(vr.steps))||2));
  const out=[];
  for(let i=0;i<n;i++){
    const v=optRound(a+(b-a)*i/(n-1), spec);
    if(!out.length || out[out.length-1]!==v) out.push(v);
  }
  return out;
}

// Weights have to add up to what they added up to before, so when a swept weight
// moves, its slack moves the other way: one named member, or every member that
// is not itself swept, in equal shares. A share that would take a member below
// zero stops it at zero and the others carry the rest, so the split stays equal
// wherever it can. With two swept members, every weight handed back is shared
// out before any is taken, and a named slack takes before an equal one, so the
// order the settings were picked in never decides whether a pair can run.
// Returns the new weights, or null when the others cannot absorb the move (the
// combination is then skipped, never forced).
//   base   the group's weights now, in order
//   moves  [{idx, val, slack}] where slack is 'even' or a member index
function applyWeightGroup(base, moves){
  const w=base.map(x=>Math.max(0, Number(x)||0));
  if(moves.some(mv=>!(mv.idx>=0 && mv.idx<w.length))) return null;
  const swept=new Set(moves.map(mv=>mv.idx));
  const plan=moves.map(mv=>{
    const named=typeof mv.slack==='number' && mv.slack>=0 && mv.slack<w.length && !swept.has(mv.slack);
    return { d:mv.val-w[mv.idx], named, pool:named ? [mv.slack] : w.map((_,i)=>i).filter(i=>!swept.has(i)) };
  });
  moves.forEach(mv=>{ w[mv.idx]=mv.val; });
  const take=(pool, d)=>{
    let rem=d, live=pool.filter(i=>w[i]>1e-12);
    while(rem>1e-9 && live.length){
      const t=Math.min(rem/live.length, Math.min.apply(null, live.map(i=>w[i])));
      live.forEach(i=>{ w[i]-=t; });
      rem-=t*live.length;
      live=live.filter(i=>w[i]>1e-12);
    }
    return rem<=1e-6;
  };
  for(const x of plan) if(x.d<0){ if(!x.pool.length) return null; const add=-x.d/x.pool.length; x.pool.forEach(i=>{ w[i]+=add; }); }
  for(const named of [true, false])
    for(const x of plan) if(x.d>1e-12 && x.named===named){ if(!x.pool.length || !take(x.pool, x.d)) return null; }
  // A weight field takes whole percents, so weights that started whole end
  // whole: each share is rounded down and the units left over go to the largest
  // remainders, the earlier member first on a tie. The total is unchanged.
  const whole=x=>Math.abs(x-Math.round(x))<1e-9;
  if(base.every(x=>whole(Number(x)||0)) && moves.every(mv=>whole(mv.val))){
    const free=w.map((_,i)=>i).filter(i=>!swept.has(i));
    const exact=free.map(i=>Math.max(0, Math.round(w[i]*1e6)/1e6));
    const fl=exact.map(Math.floor);
    const units=Math.round(exact.reduce((a,b)=>a+b,0)-fl.reduce((a,b)=>a+b,0));
    const order=free.map((_,k)=>k).sort((a,b)=>((exact[b]-fl[b])-(exact[a]-fl[a])) || a-b);
    for(let u=0;u<units;u++) fl[order[u]]++;
    free.forEach((i,k)=>{ w[i]=fl[k]; });
  }
  return w.map(x=>(x<1e-9 ? 0 : x));
}

// One tested plan: copies of the portfolio and its assets with the swept values
// written in, exactly where the form would write them. Nothing live is touched.
// Returns {p, assets, exec}, or null when a weight sweep cannot add up.
function optVariant(p, assets, exec, vars, vals){
  const v={
    p:Object.assign({}, p, {
      topup:Object.assign({}, p.topup), rf:Object.assign({}, p.rf),
      topupSched:Object.assign({}, p.topupSched, {weekdays:(p.topupSched.weekdays||[]).slice(), daysOfMonth:(p.topupSched.daysOfMonth||[]).slice()}),
      rebalSched:Object.assign({}, p.rebalSched, {weekdays:(p.rebalSched.weekdays||[]).slice(), daysOfMonth:(p.rebalSched.daysOfMonth||[]).slice()}),
      rebal:Object.assign({}, p.rebal, {rankWeights:(p.rebal.rankWeights||[]).slice()})
    }),
    assets:assets.map(a=>Object.assign({}, a, {trigger:Object.assign({}, a.trigger||{}, {tech:Object.assign({}, (a.trigger&&a.trigger.tech)||{})})})),
    exec
  };
  const late=[];
  for(let k=0;k<vars.length;k++){
    const s=optSpec(vars[k].key, p);
    if(!s) return null;
    if(s.group) continue;
    if(s.late) late.push([s, vals[k]]);
    else s.apply(v, vals[k]);
  }
  // A period goes last, so a swept amount is rescaled with it like a typed one.
  late.forEach(([s, val])=>s.apply(v, val));
  for(const group of Object.keys(OPT_GROUPS)){
    if(!optGroupVars(group, vars).length) continue;
    const w=optGroupWeights(p, vars, vals, group);
    if(!w) return null;
    if(group==='weight'){ const ids=p.assets.map(a=>a.id); v.assets.forEach(a=>{ const i=ids.indexOf(a.id); if(i>=0) a.weight=w[i]; }); v.weights=w; }
    else v.p.rebal.rankWeights=w;
  }
  return v;
}
// A group's weights with its swept members at `vals` (one per var, in the
// order of `vars`), or null when the slack cannot absorb the moves. Every
// member hands its change to the group's one slack, the first member's.
function optGroupWeights(p, vars, vals, group){
  const ks=vars.map((v,k)=>k).filter(k=>optGroupOfKey(vars[k].key)===group);
  if(!ks.length) return null;
  const sl=vars[ks[0]].slack, even=sl==null || sl==='even';
  if(group==='weight'){
    const ids=p.assets.map(a=>a.id);
    return applyWeightGroup(p.assets.map(a=>a.weight||0), ks.map(k=>({idx:ids.indexOf(+vars[k].key.split(':')[1]), val:vals[k],
      slack:even ? 'even' : ids.indexOf(+sl)})));
  }
  return applyWeightGroup(optRankBase(p), ks.map(k=>({idx:+vars[k].key.split(':')[1], val:vals[k], slack:even ? 'even' : +sl})));
}
// The figures one run is read by: the summary tile's and the advanced metrics.
function optMetricsOf(rows, rfPx, rfRate){
  // Read in the first day's money when Adjust for Inflation is on at the run.
  const res=moneyView({rows, rfPx, rfRate, assets:[]});
  rows=res.rows;
  const last=rows[rows.length-1];
  const net=last.total-last.cumTopup;
  const m=computeMetrics(res);
  return { final:last.total, net, roi:last.cumTopup>0 ? net/last.cumTopup : 0, dep:last.cumTopup,
           cash:last.total>0 ? last.cash/last.total : 0,
           sharpe:m.sharpe, sortino:m.sortino, twr:m.cagrTwr, mwr:m.cagrMwr };
}

/* ─── OPTIMISE MODE: THE FORM ──────────────────────────────────────────────────
   A gauge beside every sweepable field opens the range editor. Picking one puts
   the page in optimise mode: only the portfolio on screen runs, so the bar that
   switches portfolios stands down, ▶ Simulate becomes ▶ Optimise with Cancel
   beside it, and the note above the gate says what the next run will sweep. */
function optBtnHtml(key, label){
  return `<button type="button" class="opt-btn" data-opt="${escapeHtml(key)}" title="Add ${escapeHtml(label)} to optimisation" aria-label="Add ${escapeHtml(label)} to optimisation">${OPT_ICON}</button>`;
}
function optPlan(p){
  const specs=optVars.map(v=>optSpec(v.key, p));
  const values=optVars.map((v,k)=>optValues(specs[k], v));
  return { specs, values, runs:values.reduce((n,a)=>n*a.length, 1) };
}
// "0 to 100%", "7 to 21 bars": the unit said once, at the end. A list names
// the values it picked: "Monthly, Quarterly", "Mon, Wed, Fri".
function optRangeText(spec, vals){
  if(!vals.length) return '';
  if(spec.kind==='list') return vals.length<=4 ? vals.map(v=>spec.fmt(v)).join(', ') : spec.fmt(vals[0])+', '+spec.fmt(vals[1])+' … '+spec.fmt(vals[vals.length-1]);
  const first=(spec.kind==='num' && spec.unit!=='money') ? optFmtNum(Object.assign({}, spec, {unit:''}), vals[0]) : spec.fmt(vals[0]);
  return first+' to '+spec.fmt(vals[vals.length-1]);
}
// A swept setting that no longer qualifies (its field went away with a method,
// an asset or a trigger type) is dropped, and so is the later of two that clash,
// or a group member that would leave no other member to take up the difference.
function pruneOptVars(){
  if(!optVars.length) return;
  const p=getActive();
  const keep=[];
  let resynced=false;
  optVars.forEach(v=>{
    const s=optSpec(v.key, p);
    if(keep.length>=OPT_MAX_VARS || !s || (s.kind==='list' && !Array.isArray(v.pick) && !optValues(s, v).length) || optClash(v.key, keep)) return;
    if(s.group && optGroupVars(s.group, keep).length>=optGroupMembers(s.group, p).length-1) return;
    keep.push(v);
  });
  // One slack per group, the first member's. A sweep saved when each weight
  // had its own keeps the first one's. A slack that is gone, or is itself
  // being swept, falls back to sharing.
  Object.keys(OPT_GROUPS).forEach(group=>{
    const mine=optGroupVars(group, keep);
    if(!mine.length) return;
    const swept=mine.map(v=>optSpec(v.key, p).member);
    let sl=mine[0].slack==null ? 'even' : mine[0].slack;
    if(sl!=='even'){
      const exists=group==='weight' ? p.assets.some(a=>a.id===+sl) : (+sl>=0 && +sl<p.assets.length);
      if(!exists || swept.includes(+sl)) sl='even';
    }
    mine.forEach(v=>{ if(v.slack!==sl){ v.slack=sl; resynced=true; } });
  });
  if(keep.length!==optVars.length){ optVars=keep; optChanged(); }
  else if(resynced && persist) persist.schedule();
}
function optRowOf(btn){ return btn.closest('.sched-inline, .sched-wd-row, .param-row, .weight-row, .field-row'); }
// Everything the mode shows on the form, from optVars: the gauges, the swept
// rows, the locked portfolio bar, the gate and its note.
function syncOptUi(){
  pruneOptVars();
  const p=getActive(), on=optVars.length>0;
  document.body.classList.toggle('is-optimise', on);
  // A row can hold two gauges (a yearly schedule's month and day), so a row is
  // lit when any gauge in it is swept, decided once for all of them.
  const lit=new Set();
  document.querySelectorAll('.opt-btn').forEach(b=>{
    const key=b.dataset.opt;
    if(OPT_GROUPS[key]){
      // A group's gauge is lit while any of its members is swept, and those
      // members' rows are lit in the table.
      const mine=optGroupVars(key), full=!mine.length && optVars.length>=OPT_MAX_VARS;
      b.hidden=!optGroupMembers(key, p).length;
      b.classList.toggle('on', !!mine.length);
      b.classList.toggle('is-full', full);
      b.title = mine.length ? `Optimising ${OPT_GROUPS[key].label}: `+mine.map(v=>{ const s=optSpec(v.key, p); return s ? s.label+' '+optRangeText(s, optValues(s, v)) : ''; }).join(', ')+'. Click to change.'
              : full ? `Up to ${OPT_MAX_VARS} settings at once. Remove one to pick this.`
              : `Add ${OPT_GROUPS[key].label} to optimisation`;
      mine.forEach(v=>{ const s=optSpec(v.key, p), f=s && $((key==='weight'?'wt':'rw')+s.member), row=f && f.closest('.weight-row'); if(row) lit.add(row); });
      return;
    }
    const spec=optSpec(key, p);
    const vr=optVars.find(v=>v.key===key);
    b.hidden=!spec;
    const clash=!vr && optClash(key, optVars);
    const full=!vr && (optVars.length>=OPT_MAX_VARS || !!clash);
    b.classList.toggle('on', !!vr);
    b.classList.toggle('is-full', full);
    const label=spec ? spec.label : '';
    b.title = vr ? `Optimising ${label}: ${optRangeText(spec, optValues(spec, vr))}. Click to change.`
            : clash ? clash
            : full ? `Up to ${OPT_MAX_VARS} settings at once. Remove one to pick this.`
            : `Add ${label} to optimisation`;
    const row=optRowOf(b);
    if(row && vr && spec) lit.add(row);
  });
  document.querySelectorAll('.opt-on').forEach(r=>{ if(!lit.has(r)) r.classList.remove('opt-on'); });
  lit.forEach(r=>r.classList.add('opt-on'));
  const bar=document.querySelector('.pf-bar');
  if(bar){ bar.classList.toggle('is-locked', on); if(on) bar.title='Optimise runs one portfolio. Cancel to switch, add or remove portfolios.'; else bar.removeAttribute('title'); }
  ['addPortfolioBtn','dupPortfolioBtn','delPortfolioBtn'].forEach(id=>{ const e=$(id); if(e) e.disabled=on; });
  const sb=$('simBtn');
  if(sb){ sb.classList.toggle('is-opt', on); if(sb.dataset.running!=='1') sb.textContent=simBtnLabel(); }
  updateBtnRow();
  renderStaleNote();
  updateSimBtnState();
}
function simBtnLabel(){ return optVars.length ? '▶ Optimise' : '▶ Simulate'; }
const STALE_TEXT='Inputs changed. Press Simulate to run them.';
function renderStaleNote(){
  const el=$('staleNote'); if(!el) return;
  if(!optVars.length){ el.textContent=STALE_TEXT; return; }
  const p=getActive(); if(!p) return;
  const plan=optPlan(p), two=optVars.length>1;
  const parts=optVars.map((v,k)=>{
    const s=plan.specs[k]; if(!s) return '';
    const vals=plan.values[k];
    return '<b>'+escapeHtml(s.label)+'</b> '+escapeHtml(optRangeText(s, vals))+(two?' ('+vals.length+')':'');
  }).filter(Boolean);
  el.innerHTML=(stale ? '<span class="sn-stale">Inputs changed.</span> ' : '')+
    'Optimise <span data-no-abbr>'+escapeHtml(p.name)+'</span>: '+parts.join(' × ')+', '+plan.runs+(plan.runs===1?' run.':' runs.');
}
// After any change to what is swept: save, and send an optimisation on the board
// out of date. A comparison on the board still answers the form, so it is left
// alone. Callers redraw the form with syncOptUi.
function optChanged(){
  markStale();
  if(persist) persist.schedule();
}

/* ── The range editor ── */
let optEditKey=null, optEditReturn=null;
function optUnitAffix(spec){
  const pre=spec.unit==='money' ? (currentCurrencySymbol||'') : '';
  const suf={'%':'%', '%/yr':'%/yr', bars:'bars', days:'days', '×':'×'}[spec.unit]||'';
  return {pre, suf};
}
function optFieldText(spec, v){
  return SharedFmt.formatThousands(String(v), {maxDecimals:spec.int?0:(spec.dp==null?2:spec.dp)});
}
function openOptModal(key, from){
  // A weight opens its group's editor: the members and the slack they share.
  const group=optGroupOfKey(key);
  if(group) return openOptGroupModal(group, from);
  const p=getActive(), spec=optSpec(key, p);
  if(!p || !spec) return;
  let vr=optVars.find(v=>v.key===key);
  if(!vr){
    if(optVars.length>=OPT_MAX_VARS || optClash(key, optVars)) return;
    vr=Object.assign({key}, optDefaultRange(spec, p));
    optVars.push(vr);
    syncOptUi(); optChanged();
  }
  optEditKey=key; optEditReturn=from||null;
  $('optModalTitle').textContent='Optimise '+spec.label;
  const listy=spec.kind==='list';
  $('optNumFields').hidden=listy;
  $('optListFields').hidden=!listy;
  $('optGroupFields').hidden=true;
  $('optSlackRow').hidden=true;
  if(listy){
    // An old Start..End range opens as the options it ran, picked.
    if(!Array.isArray(vr.pick)) vr.pick=optValues(spec, vr);
    const on=new Set(vr.pick.map(String)), sel=$('optPickSel');
    sel.innerHTML=spec.options.map((o,i)=>`<option value="${i}"${on.has(String(o.v))?' selected':''}>${escapeHtml(o.l)}</option>`).join('');
    sel.size=Math.min(spec.options.length, 7);
  } else {
    const u=optUnitAffix(spec);
    [['optStart','optStartPre','optStartSuf',vr.start],['optEnd','optEndPre','optEndSuf',vr.end]].forEach(([id,pre,suf,val])=>{
      const el=$(id);
      el.setAttribute('data-min', String(spec.min)); el.setAttribute('data-max', String(spec.max));
      if(spec.int) el.setAttribute('step','1'); else el.removeAttribute('step');
      el.classList.toggle('money-input', spec.unit==='money');
      el.classList.toggle('has-suffix', !!u.suf);
      if(u.suf) el.removeAttribute('data-unitless'); else el.setAttribute('data-unitless','');
      $(pre).textContent=u.pre; $(pre).hidden=!u.pre;
      $(suf).textContent=u.suf; $(suf).hidden=!u.suf;
      el.value=optFieldText(spec, val);
    });
    $('optSteps').value=String(vr.steps);
  }
  renderOptModalNote();
  showOptModal(listy ? $('optPickSel') : $('optStart'));
}
function showOptModal(first){
  const ov=$('optModal'); ov.hidden=false;
  document.body.classList.add('opt-modal-open');
  if(first) setTimeout(()=>{ try{ first.focus(); if(first.select) first.select(); }catch(_){} }, 0);
}
// The weights editor: a switch per member, the range of each one swept, and
// the one slack they share. Opened on a group with nothing swept, it puts the
// first member in, as any other gauge adds its setting.
function openOptGroupModal(group, from){
  const p=getActive(), members=optGroupMembers(group, p);
  if(!p || !members.length) return;
  if(!optGroupVars(group).length){
    if(optGroupRoom(group, p)<1) return;
    optAddMember(members[0].key, p);
  }
  optEditKey=group; optEditReturn=from||null;
  $('optModalTitle').textContent='Optimise '+OPT_GROUPS[group].label;
  $('optNumFields').hidden=true;
  $('optListFields').hidden=true;
  $('optGroupFields').hidden=false;
  renderOptGroupFields();
  renderOptModalNote();
  showOptModal($('optMembers').querySelector('input[data-opt-f="start"]'));
}
function optAddMember(key, p){
  const group=optGroupOfKey(key), spec=optSpec(key, p);
  if(!group || !spec || optVars.some(v=>v.key===key)) return;
  optVars.push(Object.assign({key}, optDefaultRange(spec, p), {slack:optGroupSlack(group)}));
  syncOptUi(); optChanged();
}
function renderOptGroupFields(){
  const group=optEditKey, p=getActive();
  if(!OPT_GROUPS[group] || !p) return;
  const members=optGroupMembers(group, p), mine=optGroupVars(group), room=optGroupRoom(group, p);
  const others=optVars.filter(v=>!mine.includes(v)).map(v=>optSpec(v.key, p)).filter(Boolean);
  // Why a switch that is off cannot be turned on.
  const why=mine.length>=members.length-1 ? `One ${OPT_GROUPS[group].noun} has to stay out of the sweep to take up the difference.`
    : others.length ? `Up to ${OPT_MAX_VARS} settings at once, and ${others[0].label} is one. Remove it to sweep two weights.`
    : `Up to ${OPT_MAX_VARS} settings at once. Turn one off to sweep this.`;
  $('optMembers').innerHTML=members.map(m=>{
    const vr=mine.find(v=>v.key===m.key), spec=optSpec(m.key, p), off=!vr && mine.length>=room;
    const a=group==='weight' ? p.assets.find(x=>x.id===m.m) : null;
    const name=escapeHtml(m.name), key=escapeHtml(m.key);
    const head=`<label class="opt-member-head"${off ? ` title="${escapeHtml(why)}"` : ''}>
        <span class="opt-member-name">${a ? `<span class="color-dot" style="background:${assetColor(a)}"></span>` : ''}<span data-no-abbr>${name}</span></span>
        <span class="opt-member-now">now ${escapeHtml(spec.fmt(spec.get(p)))}</span>
        <span class="toggle-switch"><input type="checkbox" data-opt-member="${key}"${vr ? ' checked' : ''}${off ? ' disabled' : ''} aria-label="Sweep ${name}"/><span class="toggle-track"><span class="toggle-knob"></span></span></span>
      </label>`;
    if(!vr) return `<div class="opt-member">${head}</div>`;
    const suf=escapeHtml(optUnitAffix(spec).suf);
    const end=(f, label)=>`<div class="field-row"><div class="field-label">${label}</div><div class="affix-wrap"><input class="affix-input has-suffix" type="text" inputmode="decimal" data-opt-member="${key}" data-opt-f="${f}" data-min="${spec.min}" data-max="${spec.max}"${spec.int ? ' step="1"' : ''} value="${escapeHtml(optFieldText(spec, vr[f]))}" aria-label="${name} ${label.toLowerCase()}"/><span class="suffix">${suf}</span></div></div>`;
    return `<div class="opt-member is-on">${head}
      <div class="opt-range-row opt-member-range">${end('start', 'Start')}${end('end', 'End')}
        <div class="field-row"><div class="field-label">Steps</div><div class="affix-wrap"><input class="affix-input has-suffix" type="number" inputmode="numeric" min="2" max="${OPT_MAX_STEPS}" step="1" data-opt-member="${key}" data-opt-f="steps" value="${vr.steps}" aria-label="${name} steps"/><span class="suffix">values</span></div></div>
      </div></div>`;
  }).join('');
  const slackRow=$('optSlackRow');
  slackRow.hidden=!mine.length;
  if(mine.length){
    const swept=mine.map(v=>optSpec(v.key, p).member);
    const opts=[{v:'even', l:'All the others, in equal shares'}].concat(members.filter(m=>!swept.includes(m.m)).map(m=>({v:m.m, l:m.name})));
    $('optSlack').innerHTML=opts.map(o=>`<option value="${escapeHtml(String(o.v))}">${escapeHtml(o.l)}</option>`).join('');
    $('optSlack').value=String(optGroupSlack(group));
  }
}
function closeOptModal(){
  const ov=$('optModal'); if(!ov || ov.hidden) return;
  ov.hidden=true; document.body.classList.remove('opt-modal-open');
  const back=optEditReturn; optEditKey=null; optEditReturn=null;
  // The editor's own button may have been redrawn while it was open.
  const again=back && document.contains(back) ? back : null;
  if(again) try{ again.focus(); }catch(_){}
}
// What the range comes to, under the fields: how many values run and which, and
// for weights how many of their mixes the slack cannot absorb.
function renderOptModalNote(){
  const el=$('optPreview'); if(!el || !optEditKey) return;
  if(OPT_GROUPS[optEditKey]) return renderOptGroupNote(el, optEditKey);
  const p=getActive(), spec=optSpec(optEditKey, p), vr=optVars.find(v=>v.key===optEditKey);
  if(!spec || !vr){ el.textContent=''; return; }
  $('optModalSub').innerHTML='<span data-no-abbr>'+escapeHtml(p.name)+'</span>, now '+escapeHtml(spec.fmt(spec.get(p)))+'.'+
    (spec.key==='topupSched.period' ? optTopupPeriodDemo(p) : '');
  const vals=optValues(spec, vr);
  let html;
  if(vals.length<2) html='<span class="bad">'+(spec.kind==='list' ? 'Pick at least two values.' : 'Start and End give one value. Widen the range.')+'</span>';
  else html=optValuesText(spec, vals);
  el.innerHTML=html+optRunCapNote(getActive());
}
function optValuesText(spec, vals){
  const shown=vals.length<=8 ? vals.map(v=>spec.fmt(v)).join(', ') : vals.slice(0,3).map(v=>spec.fmt(v)).join(', ')+' … '+vals.slice(-2).map(v=>spec.fmt(v)).join(', ');
  return vals.length+' values: '+escapeHtml(shown)+'.';
}
function optRunCapNote(p){
  const plan=optPlan(p);
  return plan.runs>OPT_MAX_RUNS ? ' <span class="bad">'+plan.runs+' runs in all, over the '+OPT_MAX_RUNS+' a run allows: lower the steps.</span>' : '';
}
// How many mixes a group's swept members make, and how many of them the slack
// cannot absorb: those are skipped, never forced.
function optGroupCount(p, group){
  const mine=optGroupVars(group), vals=mine.map(v=>{ const s=optSpec(v.key, p); return s ? optValues(s, v) : []; });
  let total=0, bad=0;
  const walk=(k, acc)=>{
    if(k===mine.length){ total++; if(!optGroupWeights(p, mine, acc, group)) bad++; return; }
    vals[k].forEach(x=>walk(k+1, acc.concat([x])));
  };
  if(mine.length) walk(0, []);
  return {mine, vals, total, bad};
}
function renderOptGroupNote(el, group){
  const p=getActive();
  $('optModalSub').innerHTML='<span data-no-abbr>'+escapeHtml(p.name)+'</span>. The weights have to add up to 100%, so every weight you sweep hands its change to the one slack below.';
  const c=optGroupCount(p, group), specs=c.mine.map(v=>optSpec(v.key, p));
  if(!c.mine.length){ el.textContent='Turn on '+(group==='weight' ? 'an asset' : 'a rank')+' to sweep its weight.'; return; }
  const short=c.vals.findIndex(a=>a.length<2);
  let html;
  if(short>=0) html='<span class="bad">'+escapeHtml(specs[short].label)+': Start and End give one value. Widen the range.</span>';
  else {
    html=c.mine.length===1 ? optValuesText(specs[0], c.vals[0])
      : c.total+' mixes: '+specs.map((s,k)=>escapeHtml(s.label+' '+optRangeText(s, c.vals[k]))+' ('+c.vals[k].length+')').join(' × ')+'.';
    if(c.bad===c.total) html+=' <span class="bad">None of them can add up to 100%. Widen a range or pick another slack.</span>';
    else if(c.bad) html+=' <span class="bad">'+c.bad+' of them cannot add up to 100% and will be skipped.</span>';
  }
  el.innerHTML=html+optRunCapNote(p);
}
// The top-up period rescales the amount per top-up so each year's money stays
// the same (see optSpec). Shown as the amounts themselves, from the current input.
function optTopupPeriodDemo(p){
  const from=p.topupSched.period, sym=currentCurrencySymbol||'';
  const money=v=>sym+SharedFmt.formatThousands(String(v), {maxDecimals:2});
  const year=SharedFreq.convert(p.topup.amount, from, 'yearly', 2);
  if(year===null) return '';
  const word={weekly:'week', fortnightly:'fortnight', monthly:'month', quarterly:'quarter', yearly:'year'};
  return ' Each period keeps '+escapeHtml(money(year))+' a year:<ul class="opt-freq-demo">'+OPT_PERIODS.map(o=>{
    const v=SharedFreq.convert(p.topup.amount, from, o.v, 2);
    return '<li'+(o.v===from?' class="is-now"':'')+'><span>'+escapeHtml(o.l)+'</span><span>'+escapeHtml(money(v))+' per '+word[o.v]+'</span></li>';
  }).join('')+'</ul>';
}
function optModalEdited(){
  syncOptUi(); optChanged(); renderOptModalNote();
}
function optEditVar(){ return optVars.find(v=>v.key===optEditKey)||null; }
['optStart','optEnd'].forEach(id=>{
  const el=$(id); if(!el) return;
  el.addEventListener('input',()=>{
    const vr=optEditVar(), spec=vr&&optSpec(vr.key, getActive()); if(!spec) return;
    if(spec.unit==='money') SharedFmt.liveFormat(el, {maxDecimals:2});
    const n=SharedFmt.parseFormatted(el.value);
    if(!isFinite(n) || el.value.trim()==='') return;
    vr[id==='optStart'?'start':'end']=optClamp(n, spec.min, spec.max);
    optModalEdited();
  });
  el.addEventListener('blur',()=>{
    const vr=optEditVar(), spec=vr&&optSpec(vr.key, getActive()); if(!spec) return;
    el.value=optFieldText(spec, vr[id==='optStart'?'start':'end']);
  });
});
$('optSteps').addEventListener('input',e=>{
  const vr=optEditVar(); if(!vr) return;
  const n=parseInt(e.target.value,10); if(!isFinite(n)) return;
  vr.steps=optClamp(n, 2, OPT_MAX_STEPS);
  optModalEdited();
});
$('optPickSel').addEventListener('change',e=>{
  const vr=optEditVar(), spec=vr&&optSpec(vr.key, getActive()); if(!spec || spec.kind!=='list') return;
  vr.pick=[...e.target.selectedOptions].map(o=>spec.options[+o.value]).filter(Boolean).map(o=>o.v);
  if(vr.pick.length){ vr.start=vr.pick[0]; vr.end=vr.pick[vr.pick.length-1]; }
  optModalEdited();
});
$('optSlack').addEventListener('change',e=>{
  const group=OPT_GROUPS[optEditKey] ? optEditKey : null; if(!group) return;
  const sl=e.target.value==='even' ? 'even' : +e.target.value;
  optGroupVars(group).forEach(v=>{ v.slack=sl; });
  optModalEdited();
});
// The members' switches and ranges are redrawn as members come and go, so they
// are listened to on their box.
$('optMembers').addEventListener('change',e=>{
  const t=e.target, key=t && t.dataset.optMember;
  if(!key || t.type!=='checkbox') return;
  if(t.checked) optAddMember(key, getActive());
  else { optVars=optVars.filter(v=>v.key!==key); syncOptUi(); optChanged(); }
  renderOptGroupFields(); renderOptModalNote();
  const again=$('optMembers').querySelector(`input[type="checkbox"][data-opt-member="${key}"]`);
  if(again) try{ again.focus(); }catch(_){}
});
$('optMembers').addEventListener('input',e=>{
  const t=e.target, f=t && t.dataset.optF; if(!f) return;
  const vr=optVars.find(v=>v.key===t.dataset.optMember), spec=vr && optSpec(vr.key, getActive()); if(!spec) return;
  if(f==='steps'){
    const n=parseInt(t.value,10); if(!isFinite(n)) return;
    vr.steps=optClamp(n, 2, OPT_MAX_STEPS);
  } else {
    const n=SharedFmt.parseFormatted(t.value);
    if(!isFinite(n) || t.value.trim()==='') return;
    vr[f]=optClamp(n, spec.min, spec.max);
  }
  optModalEdited();
});
$('optMembers').addEventListener('focusout',e=>{
  const t=e.target, f=t && t.dataset.optF; if(f!=='start' && f!=='end') return;
  const vr=optVars.find(v=>v.key===t.dataset.optMember), spec=vr && optSpec(vr.key, getActive()); if(!spec) return;
  t.value=optFieldText(spec, vr[f]);
});
$('optRemoveBtn').addEventListener('click',()=>{
  const key=optEditKey;
  optVars=optVars.filter(v=>v.key!==key && optGroupOfKey(v.key)!==key);
  closeOptModal();
  syncOptUi(); optChanged();
});
$('optDoneBtn').addEventListener('click', closeOptModal);
$('optCloseBtn').addEventListener('click', closeOptModal);
$('optModal').addEventListener('mousedown',e=>{ if(e.target===$('optModal')) closeOptModal(); });
document.addEventListener('keydown',e=>{
  if($('optModal').hidden) return;
  if(e.key==='Escape'){ e.preventDefault(); closeOptModal(); }
  else if(e.key==='Enter' && e.target && e.target.tagName==='INPUT'){ e.preventDefault(); e.target.blur(); closeOptModal(); }
});
// One listener for every gauge, the ones drawn later with their tables included.
document.addEventListener('click',e=>{
  if(!e.target || !e.target.closest) return;
  const b=e.target.closest('.opt-btn');
  // A gauge inside a <label> is that label's first control, so a click on the
  // label's words would press it. Those labels hold no field of their own.
  if(!b){ const lab=e.target.closest('label'); if(lab && lab.querySelector('.opt-btn')) e.preventDefault(); return; }
  e.preventDefault(); e.stopPropagation();
  if(b.classList.contains('is-full') && !optVars.some(v=>v.key===b.dataset.opt)) return;
  openOptModal(b.dataset.opt, b);
}, true);
$('optCancelBtn').addEventListener('click',()=>{
  if($('simBtn').dataset.running==='1') optAbort=true;
  optVars=[];
  closeOptModal();
  syncOptUi(); optChanged();
});
// The gauges written into the page's markup get their picture here, once.
document.querySelectorAll('.opt-btn').forEach(b=>{ if(!b.querySelector('svg')) b.innerHTML=OPT_ICON; });
// The trigger cards are drawn by triggerParamsHtml, which the audit lifts off the
// page as it is, so their gauges are added to the drawn cards here instead.
function addTriggerGauges(wrap, p){
  if(!wrap || !p) return;
  wrap.querySelectorAll('.trigger-card [data-aid]').forEach(el=>{
    if(el.classList.contains('trigger-toggle')) return;
    const aid=el.dataset.aid, a=p.assets.find(x=>x.id===+aid); if(!a) return;
    let f=null;
    if(el.classList.contains('trig-pct')) f='pct';
    else if(el.classList.contains('trig-lookback')) f='lookback';
    else if(el.classList.contains('trig-period')) f=el.dataset.role==='ref' ? 'from' : 'freq';
    else if(el.classList.contains('ttk') && el.tagName==='INPUT') f=el.dataset.k;
    if(!f) return;
    const key=`trig:${aid}:${f}`, spec=optSpec(key, p);
    const lab=el.closest('.param-row') && el.closest('.param-row').querySelector(':scope > label');
    if(!spec || !lab || lab.querySelector('.opt-btn')) return;
    lab.insertAdjacentHTML('beforeend', ' '+optBtnHtml(key, spec.label));
  });
}

/* ─── OPTIMISE MODE: THE RUN ───────────────────────────────────────────────────
   The portfolio is copied once at the start, so an edit made while the runs are
   going cannot leak into the later ones, then every combination of the swept
   values runs on the copy through the very engine Simulate uses. Only the
   figures of each run are kept; the one the Detailed Breakdown shows is run
   again on demand, which keeps a 625-run sweep light. */
function optSnapshot(p){
  const q=Object.assign({}, p, {
    topup:Object.assign({}, p.topup), rf:Object.assign({}, p.rf),
    topupSched:JSON.parse(JSON.stringify(p.topupSched)), rebalSched:JSON.parse(JSON.stringify(p.rebalSched)),
    rebal:Object.assign({}, p.rebal, {rankWeights:(p.rebal.rankWeights||[]).slice()})
  });
  q.assets=p.assets.map(a=>Object.assign({}, a, {trigger:JSON.parse(JSON.stringify(a.trigger||makeDefaultTrigger()))}));
  return q;
}
async function runOptimisation(){
  if(persist) persist.schedule();
  hideWarning();
  const blocked=simBlockReason();
  if(blocked){ showWarning(blocked); return; }
  const startDate=$('startDate').value, endDate=$('endDate').value;
  if(!startDate||!endDate){ showWarning('Please set start and end dates.'); return; }
  if(startDate>=endDate){ showWarning('Start date must be before end date.'); return; }
  const live=getActive();
  const simBtn=$('simBtn'), key=inputsKey([live]), swept=sweepKey();
  beginRun('Optimising…');
  optAbort=false;
  try{
    const common=await prepareRun([live], startDate, endDate);
    if(!common || optAbort) return;
    const al=alignPortfolio(live, common);
    if(!al){ showWarning('No assets with data loaded.'); return; }
    // What the runs are of: '' when the form moved while the prices were on their way.
    const ran=inputsKey([live])===key && sweepKey()===swept ? key : '', data=dataKey([live]), short=al.active.length<live.assets.length;
    const P0=optSnapshot(live), vars=optVars.map(v=>Object.assign({}, v));
    const A0=P0.assets.filter(a=>al.active.some(b=>b.id===a.id));
    const exec=currentExecTiming;
    const rfRateOf=q=>q.rf.mode==='ticker' ? 0 : (q.rf.rate||0);
    const plan=(()=>{ const specs=vars.map(v=>optSpec(v.key, P0)); return {specs, values:vars.map((v,k)=>optValues(specs[k], v))}; })();
    // The reader's own settings, to measure every tested value against.
    const baseRows=simulatePortfolio(P0, A0, common, al.rfPx, exec);
    const base=optMetricsOf(baseRows, al.rfPx, rfRateOf(P0));
    const n0=plan.values[0].length, n1=plan.values[1] ? plan.values[1].length : 1, total=n0*n1;
    const grid=new Array(total);
    let done=0, lastPaint=performance.now();
    for(let j=0;j<n1;j++) for(let i=0;i<n0;i++){
      if(optAbort) return;
      const vals=[plan.values[0][i]].concat(plan.values[1] ? [plan.values[1][j]] : []);
      const v=optVariant(P0, A0, exec, vars, vals);
      grid[i+j*n0]={i, j, m:v ? optMetricsOf(simulatePortfolio(v.p, v.assets, common, al.rfPx, v.exec), al.rfPx, rfRateOf(v.p)) : null};
      done++;
      if(performance.now()-lastPaint>45){
        simBtn.innerHTML=`<span class="spinner"></span>Optimising ${done} of ${total}…`;
        await new Promise(r=>setTimeout(r, 0));
        lastPaint=performance.now();
      }
    }
    commonDates=common;
    optResult={ pid:P0.id, name:P0.name, colorHex:P0.colorHex, colorSlot:P0.colorSlot, P0, A0, vars, specs:plan.specs, values:plan.values,
      grid, base, baseVals:plan.specs.map(s=>s.get(P0)), common, rfPx:al.rfPx, exec, money:moneyUnitAt(common[0]) };
    // The breakdown opens on the best run, or on the run a saved file pointed at.
    const want=optPickWanted; optPickWanted=null;
    const best=optBestIdx(optResult, optMetricKey());
    const fits=want && want.length===vars.length && want.every((x,k)=>Number.isInteger(x) && x>=0 && x<plan.values[k].length) &&
      grid[want[0]+(want[1]||0)*n0].m;
    optPick = fits ? want.slice() : (best>=0 ? [best%n0, Math.floor(best/n0)].slice(0, vars.length) : vars.map(()=>0));
    activeDetailId=P0.id;
    showStatus($('dateRangeStatus'),`Date range: ${common[0]} → ${common[common.length-1]} (${common.length} days). ${total} runs.`, 'ok');
    hideStatus($('assetFetchStatus'));
    setBoardMode();
    renderViewSelectors();
    updateValueChart();
    updateSummary();
    showOptDetail();
    ranInputs=ran; ranData=data; ranSweep=swept; ranShort=short;
  } finally {
    if(optAbort) hideStatus($('assetFetchStatus'));   // Cancel stopped it part way
    endRun();
  }
}

/* ── Reading the sweep ── */
const OPT_METRICS = {
  roi:    {label:'ROI',         axis:'ROI (%)',              kind:'pct'},
  final:  {label:'Final value', axis:'Final value',          kind:'money'},
  net:    {label:'Net',         axis:'Net',                  kind:'money'},
  sharpe: {label:'Sharpe',      axis:'Sharpe (ratio)',       kind:'ratio'},
  sortino:{label:'Sortino',     axis:'Sortino (ratio)',      kind:'ratio'},
  twr:    {label:'CAGR (TWR)',  axis:'CAGR, TWR (%/yr)',     kind:'pct'},
  mwr:    {label:'CAGR (MWR)',  axis:'CAGR, MWR (%/yr)',     kind:'pct'}
};
function optMetricKey(){ const s=$('optMetric'); return s && OPT_METRICS[s.value] ? s.value : 'roi'; }
// A sweep's money figures are in the money it was run in (optResult.money).
function optAxisTitle(k){ const m=OPT_METRICS[k]; return m.kind==='money' ? m.axis+' ('+((optResult && optResult.money) || moneyUnit())+')' : m.axis; }
function optMetricFmt(k, v){
  if(v==null || !isFinite(v)) return ' - ';
  const kind=OPT_METRICS[k].kind;
  return kind==='pct' ? fmt.pct(v) : kind==='money' ? fmt.currency(v) : v.toFixed(2);
}
// What a chart plots for a figure: percentages as percent, the rest as they are.
function optPlotVal(k, v){ if(v==null || !isFinite(v)) return null; return OPT_METRICS[k].kind==='pct' ? v*100 : v; }
function optVal(R, idx, k){ const g=R.grid[idx]; return g && g.m && isFinite(g.m[k]) && g.m[k]!=null ? g.m[k] : null; }
function optBestIdx(R, k){ let b=-1; R.grid.forEach((g,i)=>{ const v=optVal(R,i,k); if(v!=null && (b<0 || v>optVal(R,b,k))) b=i; }); return b; }
function optWorstIdx(R, k){ let b=-1; R.grid.forEach((g,i)=>{ const v=optVal(R,i,k); if(v!=null && (b<0 || v<optVal(R,b,k))) b=i; }); return b; }
function optValsAt(R, idx){ const n0=R.values[0].length; return [R.values[0][idx%n0]].concat(R.values[1] ? [R.values[1][Math.floor(idx/n0)]] : []); }
function optSettingText(R, vals){ return R.specs.map((s,k)=>s.label+' '+s.fmt(vals[k])).join(', '); }
function optIsBase(R, vals){ return R.specs.every((s,k)=>String(vals[k])===String(R.baseVals[k])); }

// The board shows the last thing that ran: a comparison of portfolios, or a sweep.
function setBoardMode(){
  const on=!!optResult;
  $('valueTitle').textContent = on ? 'Optimisation: '+OPT_METRICS[optMetricKey()].label : 'Portfolio Value Over Time';
  $('optMetricWrap').style.display = on ? '' : 'none';
  $('showTopupsWrap').style.display = on ? 'none' : '';
  $('summaryNote').textContent = on ? '(best, your setting and worst)' : '(per portfolio)';
  $('detailNote').textContent = on ? '(one tested setting: composition & events)' : '(one portfolio: composition & events)';
  $('detailPfLabel').style.display = on ? 'none' : '';
  $('detailPfSelect').style.display = on ? 'none' : '';
  $('pricePfSelect').style.display = on ? 'none' : '';
  $('optPickWrap').hidden = !on;
  $('optPickWrapPrice').hidden = !on;
  if(!on){ $('valueCanvasWrap').style.display=''; $('optSurface').style.display='none'; purgeSurface(); optAutoCtl.clear(); }
}
// The pickers beside the breakdown: one per swept setting, except that a
// group's weights share one, which lists each mix that ran with every weight in
// it. Only what ran is offered (a mix the slack could not absorb never did),
// so whatever is picked is a run the breakdown can show. A picker's options
// carry the value indices of the settings it covers (data-dims), in order.
function optPickers(R){
  const out=[];
  R.specs.forEach((s,k)=>{
    const g=s.group && out.find(x=>x.group===s.group);
    if(g) g.dims.push(k); else out.push({group:s.group||null, dims:[k]});
  });
  const n0=R.values[0].length;
  out.forEach(pk=>{
    const seen=new Set();
    pk.opts=[];
    R.grid.forEach((g,idx)=>{
      if(!g || !g.m) return;
      const at=[idx%n0, Math.floor(idx/n0)], ix=pk.dims.map(k=>at[k]), id=ix.join(',');
      if(!seen.has(id)){ seen.add(id); pk.opts.push(ix); }
    });
    pk.opts.sort((a,b)=>a[0]-b[0] || (a[1]||0)-(b[1]||0));
  });
  return out;
}
// "Equities 40% · Bonds 10% · Gold 50%": a group's weights at one tested pick.
function optMixText(R, group, ix, dims){
  const vals=R.specs.map((_,k)=>R.values[k][dims.includes(k) ? ix[dims.indexOf(k)] : 0]);
  const w=optGroupWeights(R.P0, R.vars, vals, group);
  if(!w) return '';
  const pct=x=>String(+(+x).toFixed(2))+'%';
  return group==='weight' ? R.P0.assets.map((a,i)=>a.name+' '+pct(w[i])).join(' · ') : w.map((x,i)=>'Rank '+(i+1)+' '+pct(x)).join(' · ');
}
/* The pickers sit on Security Prices and on the Detailed Breakdown, and both
   show the one pick. Each offers Auto, which plays its tested values (or
   mixes) in turn on the charts they drive (opt-auto.js). */
const optAutoCtl=DcaOptAuto.create({
  hosts:['optPickWrap', 'optPickWrapPrice'],
  pickers:R=>optPickers(R).map(pk=>({
    label:pk.group ? OPT_GROUPS[pk.group].label : R.specs[pk.dims[0]].label,
    dims:pk.dims, opts:pk.opts, mix:!!pk.group,
    text:ix=>pk.group ? optMixText(R, pk.group, ix, pk.dims) : R.specs[pk.dims[0]].fmt(R.values[pk.dims[0]][ix[0]]) })),
  pick:()=>optPick,
  result:()=>optResult,
  show:o=>showOptDetail(o),
  saved:()=>{ if(persist) persist.schedule(); },
  charts:[{ canvas:'priceCanvas', png:'pricePngBtn', copy:'priceCopyBtn' }, { canvas:'compCanvas', png:'compPngBtn', copy:'compCopyBtn' }],
  tip:'Which tested setting the charts and the breakdown show. Auto plays each in turn.'
});
function renderOptPickers(){
  if(!optResult) return;
  const want=optAutoWanted; optAutoWanted=-1;
  optAutoCtl.render(optResult, want);
}
/* Run the picked combination again, in full, for Security Prices and the
   Detailed Breakdown. The pickers only offer runs that happened; a pick that
   is not one (nothing ran) shows the reader's own setting. Auto shows each
   tested value many times, so a run is kept once made; o.quick (Auto) lands
   each chart at once, and o.gif (a GIF being drawn) leaves the table alone. */
function showOptDetail(o){
  o=o||{};
  const R=optResult; if(!R) return;
  const vals=R.specs.map((_,k)=>R.values[k][optPick[k]||0]);
  const key=vals.map(String).join('|');
  R.runs=R.runs||new Map();
  let run=R.runs.get(key);
  if(!run){
    let v=optVariant(R.P0, R.A0, R.exec, R.vars, vals), what=optSettingText(R, vals);
    if(!v){ v={p:R.P0, assets:R.A0, exec:R.exec}; what='your current setting'; }
    run={ v, what, rows:simulatePortfolio(v.p, v.assets, R.common, R.rfPx, v.exec) };
    if(R.runs.size<200) R.runs.set(key, run);
  }
  const v=run.v, what=run.what, rows=run.rows;
  setResults([{ id:R.pid, name:R.name+' · '+what, colorHex:R.colorHex, colorSlot:R.colorSlot, rows, rfPx:R.rfPx,
    rfRate:(v.p.rf.mode==='ticker'?0:(v.p.rf.rate||0)), method:v.p.rebal.method,
    assets:v.assets.map(a=>({id:a.id,name:a.name,colorHex:a.colorHex,colorSlot:a.colorSlot,weight:a.weight,type:a.type,px:a.px.slice(),ohlc:a.ohlc,trigger:a.trigger})) }]);
  activeDetailId=R.pid;
  updatePriceChart(); updateCompChart();
  // A chart drawn afresh grows in from its axis; Auto swaps one frame for the next.
  if(o.quick) [priceChart, compChart].forEach(ch=>{ if(ch){ ch.stop(); ch.update('none'); } });
  if(!o.gif){ updateTable(); renderAssumptions(); }
}

/* ── The optimisation chart: a line for one swept setting, a surface for two ── */
const OPT_SURFACE_EXPORT_SIZE = { width:940, height:520 };
let surfaceDrawn=false;
function purgeSurface(){ if(surfaceDrawn && window.Plotly){ try{ Plotly.purge('optSurface'); }catch(_){} } surfaceDrawn=false; }
function updateOptChart(){
  const R=optResult; if(!R) return;
  const mk=optMetricKey(), meta=OPT_METRICS[mk];
  $('valueTitle').textContent='Optimisation: '+meta.label;
  const two=R.specs.length===2;
  $('valueCanvasWrap').style.display=two ? 'none' : '';
  $('optSurface').style.display=two ? '' : 'none';
  if(two){ if(valueChart){ valueChart.destroy(); valueChart=null; } drawOptSurface(); return; }
  purgeSurface();
  const s=R.specs[0], vals=R.values[0], isNum=s.kind==='num';
  const grid=cssVar('--chart-grid'), muted=cssVar('--chart-text'), text=cssVar('--text');
  const color=pfColor(R), mark=cssVar('--muted')||'#94a3b8';
  const yAt=i=>optPlotVal(mk, optVal(R, i, mk));
  const best=optBestIdx(R, mk);
  const baseIdx=vals.findIndex(v=>String(v)===String(R.baseVals[0]));
  const pt=(i,y)=>isNum ? {x:vals[i], y} : y;
  const only=(i,y)=>isNum ? (i<0?[]:[{x:vals[i], y}]) : vals.map((_,k)=>k===i?y:null);
  const datasets=[
    {label:meta.label, data:vals.map((_,i)=>pt(i, yAt(i))), borderColor:color, backgroundColor:color+'22', borderWidth:2.4,
      pointRadius:vals.length>30?0:2.5, pointHoverRadius:5, tension:0, spanGaps:false, fill:false},
    {label:'Best', data:best>=0 ? only(best, yAt(best)) : [], showLine:false, pointStyle:'circle', pointRadius:7, pointHoverRadius:7,
      borderColor:text, backgroundColor:'transparent', borderWidth:2, _opt:'best', legendSpec:{type:'point', color:text, point:{shape:'ring', stroke:text, radius:4.5, width:2}}},
  ];
  // Your setting sits on the line when it is one of the tested values, and beside
  // it on a number axis when it is not.
  const baseY=optPlotVal(mk, R.base[mk]);
  if(isNum || baseIdx>=0) datasets.push({label:'Your current setting', data:isNum ? [{x:Number(R.baseVals[0]), y:baseY}] : only(baseIdx, baseY),
    showLine:false, pointStyle:'rect', pointRadius:5, pointHoverRadius:6, borderColor:mark, backgroundColor:mark, _opt:'base',
    legendSpec:{type:'point', color:mark, point:{shape:'rect', fill:mark, radius:4}}});
  const legendEl=$('valueLegend'); legendEl.innerHTML='';
  datasets.forEach((ds,idx)=>{
    const item=document.createElement('div'); item.className='legend-item';
    SharedLegend.attach(item, SharedLegend.specOf(ds), ds.label);
    item.addEventListener('click',()=>{ if(!valueChart) return; const vis=!valueChart.isDatasetVisible(idx); valueChart.setDatasetVisibility(idx, vis); item.classList.toggle('hidden', !vis); valueChart.update(); });
    legendEl.appendChild(item);
  });
  const xs=isNum ? vals.concat([Number(R.baseVals[0])]).filter(isFinite) : null;
  const xmin=isNum ? Math.min.apply(null, xs) : 0, xmax=isNum ? Math.max.apply(null, xs) : vals.length-1;
  const yTick=v=>meta.kind==='pct' ? fmt.num(v, Math.abs(v)<10?1:0)+'%' : meta.kind==='money' ? fmt.currency(v,true) : fmt.num(v,2);
  const xLabel=ctx=>isNum ? s.fmt(ctx.parsed.x) : (s.fmt(vals[ctx.dataIndex]));
  const yText=ctx=>{ const raw=ctx.parsed.y; return raw==null ? 'not run' : optMetricFmt(mk, meta.kind==='pct' ? raw/100 : raw); };
  const opts={
    responsive:true, maintainAspectRatio:false, animation:{duration:300},
    interaction:{mode:'nearest', axis:'x', intersect:false},
    plugins:{ legend:{display:false}, tooltip:SharedChartTip.options({
      filter:item=>item.dataset._opt!=='best',
      callbacks:{ title:ctx=>ctx[0] ? s.label+': '+xLabel(ctx[0]) : '', label:ctx=>`  ${ctx.dataset.label}: ${yText(ctx)}`,
        afterBody(items){ if(items.length) $('valueHoverBox').textContent=`${s.label} ${xLabel(items[0])}  -  `+items.map(i=>`${i.dataset.label}: ${yText(i)}`).join('  |  '); }},
      backgroundColor:cssVar('--panel')||'#11172a', titleColor:text, bodyColor:muted, borderColor:grid, borderWidth:1, padding:10}),
      zoom:SharedZoom.options({min:xmin, max:xmax, points:vals.length}),
      sharedYFit:{auto:{axes:['y']}}},
    scales:{
      x: isNum
        ? {type:'linear', title:{display:true,text:s.label+optUnitBracket(s),color:muted,font:{size:11}}, ticks:{color:muted,maxTicksLimit:12,font:{size:11},callback:v=>s.fmt(v)}, grid:{color:grid}}
        : {type:'category', title:{display:true,text:s.label,color:muted,font:{size:11}}, ticks:{color:muted,font:{size:11}}, grid:{color:grid}},
      y:{title:{display:true,text:optAxisTitle(mk),color:muted,font:{size:11}}, ticks:{color:muted,font:{size:11},callback:yTick}, grid:{color:grid}}}
  };
  if(valueChart) valueChart.destroy();
  valueChart=new Chart($('valueCanvas'),{type:'line', data:isNum ? {datasets} : {labels:vals.map(v=>s.fmt(v)), datasets}, options:opts, plugins:[SharedZoom.plugin]});
  valueChart.update();
  $('valueHoverBox').textContent='Hover to read each tested value.';
}
// A swept setting is an amount the reader types, so it is in the base currency.
function optUnitBracket(s){
  if(s.unit==='money') return ' ('+baseCurrency+')';
  return s.unit ? ' ('+s.unit+')' : '';
}
let _plotlyPromise=null;
// Plotly (~3.5 MB) draws only the two-setting surface, so it loads on first use.
function ensurePlotly(){
  if(window.Plotly) return Promise.resolve();
  if(_plotlyPromise) return _plotlyPromise;
  _plotlyPromise=new Promise((resolve,reject)=>{
    const sc=document.createElement('script');
    sc.src='https://cdnjs.cloudflare.com/ajax/libs/plotly.js/2.27.1/plotly.min.js';
    sc.onload=()=>resolve();
    sc.onerror=()=>{ _plotlyPromise=null; reject(new Error('Failed to load Plotly')); };
    document.head.appendChild(sc);
  });
  return _plotlyPromise;
}
const OPT_CAMERA={eye:{x:1.65, y:-1.65, z:1.05}};
function drawOptSurface(){
  const R=optResult; if(!R) return Promise.resolve();
  const mk=optMetricKey(), meta=OPT_METRICS[mk];
  const [s0,s1]=R.specs, [v0,v1]=R.values, n0=v0.length;
  const axisVals=(s,vals)=>s.kind==='num' ? vals.slice() : vals.map((_,i)=>i);
  const xs=axisVals(s0,v0), ys=axisVals(s1,v1);
  const z=[], txt=[];
  for(let j=0;j<v1.length;j++){
    const row=[], trow=[];
    for(let i=0;i<n0;i++){
      const raw=optVal(R, i+j*n0, mk);
      row.push(optPlotVal(mk, raw));
      trow.push(escapeHtml(s0.label)+': '+escapeHtml(s0.fmt(v0[i]))+'<br>'+escapeHtml(s1.label)+': '+escapeHtml(s1.fmt(v1[j]))+'<br>'+
        escapeHtml(meta.label)+': '+(raw==null ? 'not run, the weights cannot add up' : escapeHtml(optMetricFmt(mk, raw))));
    }
    z.push(row); txt.push(trow);
  }
  const text=cssVar('--text'), muted=cssVar('--chart-text'), grid=cssVar('--chart-grid'), mark=cssVar('--muted');
  const best=optBestIdx(R, mk);
  const at=(s,vals,v)=>s.kind==='num' ? Number(v) : vals.findIndex(x=>String(x)===String(v));
  // hovertext, not hovertemplate '%{text}': Plotly looks %{text} up as text[x][y] on a
  // surface (transposed), so it showed the wrong cell or a raw '%{text}' off a square grid.
  const data=[{type:'surface', x:xs, y:ys, z, hovertext:txt, hoverinfo:'text',
    colorscale:[[0, cssVar('--gold')], [0.5, cssVar('--line-c')], [1, cssVar('--line-a')]],
    colorbar:{title:{text:optAxisTitle(mk), side:'right', font:{color:muted, size:11}}, tickfont:{color:muted, size:10}, thickness:12, len:0.75},
    contours:{z:{show:true, usecolormap:true, project:{z:false}}}}];
  if(best>=0){
    const bv=optValsAt(R, best);
    data.push({type:'scatter3d', mode:'markers', name:'Best', x:[at(s0,v0,bv[0])], y:[at(s1,v1,bv[1])], z:[optPlotVal(mk, optVal(R,best,mk))],
      marker:{symbol:'circle-open', size:9, color:text, line:{width:3, color:text}}, hovertemplate:'Best<extra></extra>'});
  }
  const bx=at(s0,v0,R.baseVals[0]), by=at(s1,v1,R.baseVals[1]);
  // A list axis gives an index (-1 when the value is not in the list); a number
  // axis gives the value itself, which may be negative (a histogram threshold).
  const okAt=(s,v)=> s.kind==='num' ? isFinite(v) : (v>=0);
  const hasBase=okAt(s0,bx) && okAt(s1,by);
  if(hasBase) data.push({type:'scatter3d', mode:'markers', name:'Your current setting', x:[bx], y:[by], z:[optPlotVal(mk, R.base[mk])],
    marker:{symbol:'square', size:5, color:mark}, hovertemplate:'Your current setting<extra></extra>'});
  const ax=(s,vals)=>Object.assign({title:{text:s.label+(s.kind==='num'?optUnitBracket(s):'')}, color:muted, gridcolor:grid, zerolinecolor:grid, showbackground:false},
    s.kind==='list' ? {tickvals:vals.map((_,i)=>i), ticktext:vals.map(v=>s.fmt(v))} : {});
  const zt=meta.kind==='pct' ? {ticksuffix:'%'} : meta.kind==='money' ? {tickprefix:currentCurrencySymbol||'', tickformat:',.0f'} : {tickformat:'.2f'};
  const layout={autosize:true, margin:{l:0, r:0, t:0, b:0}, paper_bgcolor:'rgba(0,0,0,0)', showlegend:false,
    font:{family:'DM Sans, sans-serif', color:text},
    scene:{xaxis:ax(s0,v0), yaxis:ax(s1,v1), zaxis:Object.assign({title:{text:optAxisTitle(mk)}, color:muted, gridcolor:grid, zerolinecolor:grid, showbackground:false}, zt),
      camera:OPT_CAMERA},
    uirevision:'opt'};
  // The key under the chart: the two marks (the colour bar names the surface).
  const legendEl=$('valueLegend'); legendEl.innerHTML='';
  const items=[[{type:'area', fill:cssVar('--line-a'), fill2:cssVar('--gold')}, meta.label+', blue high, gold low']];
  if(best>=0) items.push([{type:'point', color:text, point:{shape:'ring', stroke:text, radius:4.5, width:2}}, 'Best']);
  if(hasBase) items.push([{type:'point', color:mark, point:{shape:'rect', fill:mark, radius:4}}, 'Your current setting']);
  items.forEach(([spec,label])=>{ const it=document.createElement('div'); it.className='legend-item'; it.style.cursor='default'; SharedLegend.attach(it, spec, label); legendEl.appendChild(it); });
  $('valueHoverBox').textContent='Drag to turn the surface, scroll to zoom, hover to read a run.';
  return ensurePlotly()
    .then(()=>Plotly.react('optSurface', data, layout, {responsive:true, displayModeBar:false, displaylogo:false}))
    .then(()=>{ surfaceDrawn=true; })
    .catch(()=>{ $('optSurface').innerHTML='<p style="padding:20px;text-align:center;color:var(--muted)">Could not load the 3D plotting library (Plotly). Check your connection and try again.</p>'; });
}
function wmPlotlyImage(){
  return { source:WM_LOGO_SRC, xref:'paper', yref:'paper', x:1, y:0.07, xanchor:'right', yanchor:'bottom',
    sizex:0.035, sizey:0.05, sizing:'contain', opacity:0.22, layer:'above' };
}
// A surface export carries the title and the watermark the canvas exports do.
async function withSurfaceMarks(fn){
  await ensurePlotly();
  const isLight=document.body.classList.contains('light');
  const title={ xref:'paper', yref:'paper', x:0.5, y:1.06, xanchor:'center', yanchor:'bottom', showarrow:false,
    text:'<b>'+escapeHtml(valueChartTitle())+'</b>', font:{ size:14, color:isLight?'#14203A':'#EAF1FF', family:'DM Sans, sans-serif' } };
  const wm={ xref:'paper', yref:'paper', x:1, y:0, xanchor:'right', yanchor:'bottom', showarrow:false,
    text:'Made using tool.adjiebrotots.com/dcasimulator/portfolio', font:{ size:10, color:'rgba(60,60,60,0.22)', family:'DM Sans, sans-serif' } };
  const bg=isLight?'#ffffff':'#0F1728';
  await Plotly.relayout('optSurface', { annotations:[title, wm], images:[wmPlotlyImage()], paper_bgcolor:bg, 'margin.t':40 });
  try { return await fn(); }
  finally { await Plotly.relayout('optSurface', { annotations:[], images:[], paper_bgcolor:'rgba(0,0,0,0)', 'margin.t':0 }); }
}
function surfaceOnBoard(){ return !!(optResult && optResult.specs.length===2 && surfaceDrawn); }
function valueChartTitle(){
  if(!optResult) return 'Portfolio Value Over Time';
  return 'Optimisation: '+OPT_METRICS[optMetricKey()].label+' by '+optResult.specs.map(s=>s.label).join(' and ');
}

/* ── The answer, the tiles and the caveat for a sweep ── */
function renderOptVerdict(){
  const el=$('verdict'), R=optResult; if(!el || !R) return;
  const num=t=>'<span class="v-num">'+escapeHtml(t)+'</span>';
  const nm=t=>'<span data-no-abbr>'+escapeHtml(t)+'</span>';
  const mk=optMetricKey(), meta=OPT_METRICS[mk];
  const ran=R.grid.filter(g=>g.m).length, skipped=R.grid.length-ran;
  const best=optBestIdx(R, mk), worst=optWorstIdx(R, mk);
  const phrase=vals=>R.specs.map((s,k)=>nm(s.label)+' at '+num(s.fmt(vals[k]))).join(' and ');
  const skipNote=skipped ? ' '+skipped+(skipped===1?' combination was':' combinations were')+' skipped because the weights could not add up to 100%.' : '';
  if(best<0){
    SharedVerdict.set(el, { tone:'', title:'None of the tested settings could run.',
      body:'Every combination left the weights unable to add up to 100%. Widen the range or pick another slack.' });
    return;
  }
  const bv=optVal(R,best,mk), wv=optVal(R,worst,mk);
  const tol=x=>1e-9*Math.max(1, Math.abs(x));
  const ties=R.grid.filter((g,i)=>{ const v=optVal(R,i,mk); return v!=null && Math.abs(v-bv)<=tol(bv); }).length;
  const bestVals=optValsAt(R, best);
  const what=R.specs.length===1 ? 'value' : 'combination';
  let title;
  if(Math.abs(bv-wv)<=tol(bv)) title=R.specs.map(s=>nm(s.label)).join(' and ')+' made no difference to '+meta.label+' here: every tested '+what+' gave '+num(optMetricFmt(mk,bv))+'.';
  else if(ties>1) title=meta.label+' tops out at '+num(optMetricFmt(mk,bv))+', reached by '+ties+' of the '+ran+' tested, the first with '+phrase(bestVals)+'.';
  else if(optIsBase(R, bestVals)) title='Your current setting is already the best '+meta.label+' of the '+ran+' tested: '+num(optMetricFmt(mk,bv))+'.';
  else title=meta.label+' peaks at '+num(optMetricFmt(mk,bv))+' with '+phrase(bestVals)+'.';
  // Your setting and the lowest are the tiles under it.
  const body='Tested '+ran+' '+(ran===1?what:what+'s')+' on '+nm(R.name)+'.'+skipNote+
    (/ prices$/.test(R.money||'') ? ' Every amount is in '+escapeHtml(R.money.replace(/^\S+ at | prices$/g,''))+' money.' : '');
  SharedVerdict.set(el, { tone:'', title, body });
}
function updateOptSummary(){
  const sg=$('summaryGrid'), R=optResult; if(!sg || !R) return;
  const mk=optMetricKey(), meta=OPT_METRICS[mk];
  const best=optBestIdx(R, mk), worst=optWorstIdx(R, mk);
  const tiles=[];
  if(best>=0) tiles.push({title:'Best '+meta.label, sub:optSettingText(R, optValsAt(R,best)), m:R.grid[best].m, color:cssVar('--gold')});
  tiles.push({title:'Your current setting', sub:R.specs.map((s,k)=>s.label+' '+s.fmt(R.baseVals[k])).join(', '), m:R.base, color:pfColor(R)});
  if(worst>=0 && worst!==best) tiles.push({title:'Worst '+meta.label, sub:optSettingText(R, optValsAt(R,worst)), m:R.grid[worst].m, color:cssVar('--muted')});
  const advStyle=`display:${showAdvanced?'grid':'none'}`;
  // The figure the sweep is ranked by leads each tile's figures, unless the tile
  // already shows it (final value, net and ROI always do).
  const shownAlready=mk==='final' || mk==='net' || mk==='roi';
  sg.innerHTML=tiles.map(t=>`<div class="tile" style="border-left:3px solid ${t.color}">
      <div class="label">${escapeHtml(t.title)}</div>
      <div style="font-size:.74rem;color:var(--muted);margin:1px 0 4px" data-no-abbr>${escapeHtml(t.sub)}</div>
      <div class="value">${fmt.currency(t.m.final)}</div>
      <div style="font-size:.75rem;color:var(--muted);margin-top:3px">${shownAlready ? '' : escapeHtml(meta.label)+' <b>'+escapeHtml(optMetricFmt(mk, t.m[mk]))+'</b> · '}Net ${fmt.currency(t.m.net)} · ROI ${fmt.pct(t.m.roi)}</div>
      <div style="font-size:.72rem;color:var(--muted);margin-top:2px">Topped up ${fmt.currency(t.m.dep)} · Cash ${fmt.pct(t.m.cash)}</div>
      <div class="adv-metrics" style="${advStyle}">
        ${metricCell('Sharpe', fmtRatio(t.m.sharpe), METRIC_TIPS.sharpe)}
        ${metricCell('Sortino', fmtRatio(t.m.sortino), METRIC_TIPS.sortino)}
        ${metricCell('CAGR (TWR)', fmtMetPct(t.m.twr), METRIC_TIPS.twr)}
        ${metricCell('CAGR (MWR)', fmtMetPct(t.m.mwr), METRIC_TIPS.mwr)}
      </div>
    </div>`).join('');
  renderVerdict();
  renderAssumptions();
}
// The lines a sweep adds to What this assumes.
function optAssumptionLines(){
  const R=optResult; if(!R) return [];
  const nm=t=>'<span data-no-abbr>'+escapeHtml(t)+'</span>';
  const parts=R.specs.map((s,k)=>{
    let t=nm(s.label)+' from '+escapeHtml(optRangeText(s, R.values[k]));
    if(s.group && !R.specs.some((o,j)=>j>k && o.group===s.group)){
      // Who takes up the difference, said once for the group: the named slack,
      // else every member of the group that is not swept (named too when that
      // is just one).
      const sl=R.vars[R.specs.findIndex(o=>o.group===s.group)].slack, swept=R.specs.filter(o=>o.group===s.group).map(o=>o.member);
      const all=s.group==='weight' ? R.P0.assets.map(a=>({m:a.id, n:a.name})) : R.P0.assets.map((_,i)=>({m:i, n:'Rank '+(i+1)}));
      const named=(sl==null || sl==='even') ? null : all.find(x=>x.m===+sl);
      const pool=named ? [named] : all.filter(x=>!swept.includes(x.m));
      t+=pool.length===1 ? ', '+nm(pool[0].n)+' taking up the difference'
        : ', the other '+pool.length+' '+(s.group==='weight'?'assets':'ranks')+' sharing the difference equally';
    }
    if(s.key==='topupSched.period') t+=', the amount per top-up following it so each year\'s money stays the same';
    return t;
  });
  return [
    '<strong>Only '+nm(R.name)+' runs, '+R.grid.length+' times,</strong> with '+parts.join(' and ')+'. Everything else stays as set.'
  ];
}

/* ─── SIMULATE BUTTON GATING ──────────────────────────────────────────────────
   The Simulate button is greyed out (but still hoverable) whenever a required
   input is missing, with the reason surfaced as a tooltip on hover. The weight
   check only applies to weight-based methods so future weight-free methods are
   never blocked by it. ───────────────────────────────────────────────────────── */
function pfBlockReason(p){
  if(!p.assets.length) return `Portfolio "${p.name}" has no assets yet.`;
  if(methodNeedsWeights(p.rebal.method) && Math.abs(totalWeight(p)-100)>0.5)
    return `Asset weights in "${p.name}" must sum to 100% (currently ${fmt.num(totalWeight(p),1)}%).`;
  if(methodNeedsRankWeights(p.rebal.method) && p.rebal.rankWeights && p.rebal.rankWeights.length && Math.abs(rankWeightTotal(p)-100)>0.5)
    return `Rank weights in "${p.name}" must sum to 100% (currently ${fmt.num(rankWeightTotal(p),1)}%).`;
  if((p.topup.amount||0)<=0) return `Top-up amount in "${p.name}" must be greater than zero.`;
  if(p.rf.mode==='ticker' && !p.rf.ticker) return `Enter a risk-free ticker for "${p.name}" or switch it to a fixed rate.`;
  return '';
}
function simBlockReason(){
  // Optimise runs the active portfolio alone, so only it has to be ready.
  if(optVars.length){
    const p=getActive();
    if(!p) return 'Add a portfolio to optimise.';
    const r=pfBlockReason(p); if(r) return r;
    const plan=optPlan(p);
    for(let k=0;k<optVars.length;k++){
      const sp=plan.specs[k];
      if(!sp) return 'A swept setting no longer applies. Pick it again.';
      if(plan.values[k].length<2) return sp.kind==='list' ? `${sp.label}: pick at least two values.` : `${sp.label}: Start and End give one value. Widen the range.`;
    }
    if(plan.runs>OPT_MAX_RUNS) return `${plan.runs} runs is more than the ${OPT_MAX_RUNS} an optimisation allows. Lower the steps.`;
    for(const group of Object.keys(OPT_GROUPS)){
      const c=optGroupCount(p, group);
      if(c.total && c.bad===c.total) return `None of the ${OPT_GROUPS[group].label} mixes can add up to 100%. Widen a range or pick another slack.`;
    }
    return '';
  }
  if(!portfolios.length) return 'Add at least one portfolio to simulate.';
  for(const p of portfolios){ const r=pfBlockReason(p); if(r) return r; }
  return '';
}
function updateSimBtnState(){
  const b=$('simBtn'); if(!b || b.dataset.running==='1') return;
  const reason=simBlockReason();
  if(reason){ b.classList.add('is-disabled'); b.setAttribute('aria-disabled','true'); b.setAttribute('data-tip',reason); }
  else { b.classList.remove('is-disabled'); b.removeAttribute('aria-disabled'); b.removeAttribute('data-tip'); }
  b.disabled=!reason && !runWanted();
  b.setAttribute('aria-busy','false');
  if(report) report.sync();
}
// The gate while a run is going, and after it: an edit made on the way shows then.
function beginRun(words){
  const b=$('simBtn');
  b.dataset.running='1'; b.setAttribute('aria-busy','true'); b.disabled=true;
  b.classList.remove('is-disabled'); b.removeAttribute('data-tip');
  b.innerHTML='<span class="spinner"></span>'+words;
  if(report) report.sync();
}
function endRun(){ const b=$('simBtn'); delete b.dataset.running; b.textContent=simBtnLabel(); settleStale(); }

/* ─── PREPARE A RUN ─── */
// Fetch any uncovered ticker, build every asset's price series and return the
// shared date axis: the trading days every asset of `pfs` (and each risk-free
// ticker) has in common. null, after saying why, when there is none.
async function prepareRun(pfs, startDate, endDate){
  showStatus($('assetFetchStatus'),'Preparing simulation...','loading');

  // Gather every ticker referenced across the portfolios (assets + risk-free).
  const tickers=new Set();
  pfs.forEach(p=>{
    p.assets.forEach(a=>{ if(a.type==='ticker'&&a.ticker) tickers.add(a.ticker.toUpperCase()); });
    if(p.rf.mode==='ticker'&&p.rf.ticker) tickers.add(p.rf.ticker.toUpperCase());
  });
  // Fetch every uncovered ticker in ONE batched request (not one-by-one) to
  // keep Worker invocations to a minimum.
  const missing=[...tickers].filter(tk=>!isTickerRangeCovered(tk,startDate,endDate));
  if(missing.length){
    showStatus($('assetFetchStatus'),'Fetching '+missing.length+' ticker(s) in one request…','loading');
    try{
      const map=await window.SharedYF.fetchPricesBatch(missing,startDate,endDate);
      for(const tk of missing){
        const r=map[tk];
        // Merge (don't clobber) so any wider history already cached survives.
        if(!storeBatchResult(tk, r, startDate, endDate)){
          showWarning('Could not load data for '+tk+(r&&r.error?': '+r.error:'')+'.');
        }
      }
      persistPriceCache(); renderPoolChips(); refreshAssetPoolSelect(); updateRateInfo();
    }catch(err){ showWarning('Could not load ticker data: '+err.message); }
  }

  // Every price is counted in the base currency, so the rates each ticker needs
  // are loaded first (../money.js: kept in this browser, fetched where missing).
  const fxNeeded=[...tickers].filter(t=>DcaMoney.needsConversion(quoteOf(t), baseCurrency));
  let fxFailed=[];
  if(fxNeeded.length){
    showStatus($('assetFetchStatus'),'Loading exchange rates…','loading');
    fxFailed=await DcaMoney.ensureFx(fxNeeded.map(quoteOf).concat([baseCurrency]), startDate, endDate);
  }
  await ensureCpiNow();
  // A ticker's slice in the base currency, or null (with a warning) when the
  // rates it needs could not be loaded.
  const inBase=(tk, slice)=>{
    const q=quoteOf(tk), qCode=DcaMoney.unitOf(q).code;
    if(DcaMoney.needsConversion(q, baseCurrency) && (fxFailed.includes(qCode) || fxFailed.includes(baseCurrency))){
      showWarning('Exchange rates from '+qCode+' to '+baseCurrency+' could not be loaded, so '+tk+' was left out. Try again in a moment.');
      return null;
    }
    return DcaMoney.convert(slice, slice.dates, q, baseCurrency);
  };

  // Build raw price series for every asset; collect date series for intersection.
  // Custom assets are seeded purely from their own characteristics so an identical
  // asset follows the same price path in every portfolio - a fair comparison.
  const seriesDates=[];
  pfs.forEach(p=>{
    p.assets.forEach(a=>{
      if(a.type==='custom'){
        const seed=deriveSeed(currentRandomSeed, `${a.name}|${a.returnPct}|${a.stdPct}`);
        a.priceData=generateGBMPrices(startDate,endDate,a.returnPct,a.stdPct,100,createSeededRng(seed));
        a.loaded=true;
      } else {
        const slice=getCachedPriceSlice(a.ticker,startDate,endDate);
        a.priceData=slice ? inBase(String(a.ticker).toUpperCase(), slice) : null; a.loaded=!!a.priceData;
        if(!slice) showWarning('No data in selected range for '+a.ticker+'.');
      }
      if(a.priceData&&a.priceData.dates.length) seriesDates.push(a.priceData.dates);
    });
    if(p.rf.mode==='ticker'){
      const slice=getCachedPriceSlice(p.rf.ticker,startDate,endDate);
      p._rfData=slice ? inBase(String(p.rf.ticker).toUpperCase(), slice) : null;
      if(!slice){ showWarning('No data in selected range for risk-free ticker '+p.rf.ticker+'.'); }
      else if(p._rfData) seriesDates.push(p._rfData.dates);
    } else p._rfData=null;
  });
  if(!seriesDates.length){ showWarning('No assets with data loaded.'); return null; }

  // Intersection of trading days across every series in every portfolio.
  let common=seriesDates[0].slice();
  for(let k=1;k<seriesDates.length;k++){ const s=new Set(seriesDates[k]); common=common.filter(d=>s.has(d)); }
  common.sort();
  if(common.length<2){ showWarning('No overlapping trading days across all portfolios/assets.'); return null; }
  return common;
}
// One portfolio's assets priced on the shared axis, and its risk-free series.
function alignPortfolio(p, common){
  const active=p.assets.filter(a=>a.priceData&&a.priceData.dates.length);
  if(!active.length) return null;
  active.forEach(a=>{
    const pd=a.priceData, at=new Map(); pd.dates.forEach((d,i)=>at.set(d,i));
    a.px=common.map(d=>pd.prices[at.get(d)]);
    a.ohlc=(pd.opens && pd.highs && pd.lows) ? {o:common.map(d=>pd.opens[at.get(d)]), h:common.map(d=>pd.highs[at.get(d)]), l:common.map(d=>pd.lows[at.get(d)])} : null;
  });
  let rfPx=null;
  if(p._rfData){ const m=new Map(); p._rfData.dates.forEach((d,i)=>m.set(d,p._rfData.prices[i])); rfPx=common.map(d=>m.get(d)); }
  return {active, rfPx};
}

/* ─── RUN SIMULATION (all portfolios on a shared date axis) ─── */
async function runSimulation(){
  // With settings picked to sweep, the gate runs the sweep instead.
  if(optVars.length) return runOptimisation();
  if(persist) persist.schedule(); // runSimulation follows every change — save it
  hideWarning();
  const blocked=simBlockReason();
  if(blocked){ showWarning(blocked); return; }
  const startDate=$('startDate').value, endDate=$('endDate').value;
  if(!startDate||!endDate){ showWarning('Please set start and end dates.'); return; }
  if(startDate>=endDate){ showWarning('Start date must be before end date.'); return; }

  const key=inputsKey(portfolios);
  beginRun('Running…');
  try{
    const common=await prepareRun(portfolios, startDate, endDate);
    if(!common) return;
    // An edit made while the prices were on their way is in some of them and not
    // in others, so such a board answers no form at all ('').
    const ran=inputsKey(portfolios)===key ? key : '';
    commonDates=common;

    // Run each portfolio independently on the shared axis.
    const results=[], fillNotes=[];
    portfolios.forEach(p=>{
      const al=alignPortfolio(p, common);
      if(!al) return;
      const active=al.active, rfPx=al.rfPx;
      const rows=simulatePortfolio(p, active, common, rfPx, currentExecTiming);
      // Carry each asset's close-price series (aligned to the shared date axis) and
      // its trigger so the Security Prices subsection can chart prices, candlesticks
      // and (for Rule-Based tech triggers) the underlying indicators on demand.
      if(rows.openProxied) fillNotes.push(`${p.name}: ${rows.openProxied} trade(s) at the previous close, no open price in the data`);
      if(rows.unfilled) fillNotes.push(`${p.name}: ${rows.unfilled} decision(s) on the last day not filled`);
      results.push({ id:p.id, name:p.name, colorHex:p.colorHex, colorSlot:p.colorSlot, rows, rfPx, rfRate:(p.rf.mode==='ticker'?0:(p.rf.rate||0)), method:p.rebal.method,
        assets:active.map(a=>({id:a.id,name:a.name,colorHex:a.colorHex,colorSlot:a.colorSlot,weight:a.weight,type:a.type,px:a.px.slice(),ohlc:a.ohlc,trigger:a.trigger})) });
      // reflect "loaded" badges for tickers in the active portfolio's asset list
      if(p.id===activePortfolioId){ active.forEach(a=>{ const el=$('aLoad'+a.id); if(el&&a.type==='ticker'){ el.className='status-bar status-ok'; el.textContent='✓ Loaded'; } }); }
    });
    if(!results.length){ showWarning('No portfolios produced results.'); return; }

    setResults(results);
    optResult=null; setBoardMode();   // the board is a comparison again
    if(!simResults.some(r=>r.id===activeDetailId)) activeDetailId=simResults[0].id;

    showStatus($('dateRangeStatus'),`Date range: ${common[0]} → ${common[common.length-1]} (${common.length} days)`+(fillNotes.length?'. '+fillNotes.join('. ')+'.':''), fillNotes.length?'warn':'ok');
    hideStatus($('assetFetchStatus'));
    renderViewSelectors();
    updateValueChart();
    updateSummary();
    updatePriceChart();
    updateCompChart();
    updateTable();
    ranInputs=ran; ranData=dataKey(portfolios); ranSweep=null;
    ranShort=results.length<portfolios.length || results.some(r=>r.assets.length<portfolios.find(p=>p.id===r.id).assets.length);
  } finally {
    endRun();
  }
}

/* ─── VIEW SELECTOR (one chooser drives every Detailed Breakdown subsection) ─── */
function renderViewSelectors(){
  if(optResult){ renderOptPickers(); return; }
  // Security Prices has its own copy of the chooser; both show the one portfolio.
  ['detailPfSelect', 'pricePfSelect'].forEach(id=>{
    const sel=$(id);
    if(sel){ sel.innerHTML=simResults.map(r=>`<option value="${r.id}">${escapeHtml(r.name)}</option>`).join(''); sel.value=String(activeDetailId); }
  });
}

/* ─── VALUE CHART (one line per portfolio + per-portfolio top-ups) ─── */
function updateValueChart(){
  if(optResult) return updateOptChart();
  if(!simResults.length) return;
  const dates=commonDates;
  const grid=cssVar('--chart-grid'), muted=cssVar('--chart-text'), text=cssVar('--text');
  const legendEl=$('valueLegend'); legendEl.innerHTML='';
  const datasets=[];
  valueDsPairs=[]; hiddenPf.clear();

  simResults.forEach((res,idx)=>{
    const color=pfColor(res);
    const valueIdx=datasets.length;
    datasets.push({label:res.name, data:res.rows.map(r=>r.total), borderColor:color, backgroundColor:color+'22', borderWidth:2.6, pointRadius:0, pointHoverRadius:5, tension:0.15, fill:false, _type:'value'});
    const topupIdx=datasets.length;
    datasets.push({label:res.name+' Top-Ups', data:res.rows.map(r=>r.cumTopup), borderColor:color, backgroundColor:'transparent', borderWidth:1.5, borderDash:[6,4], pointRadius:0, pointHoverRadius:4, tension:0, fill:false, _type:'topup'});
    valueDsPairs[idx]={value:valueIdx, topup:topupIdx};

    const item=document.createElement('div'); item.className='legend-item';
    SharedLegend.attach(item, SharedLegend.fromDataset(datasets[valueIdx]), res.name);
    item.addEventListener('click',()=>{
      if(!valueChart) return;
      // Hiding a portfolio's value line also hides its top-ups line; showing it
      // restores the top-ups line only when the global "Show Top-Ups" toggle is on.
      const nowHidden=!hiddenPf.has(idx);
      if(nowHidden) hiddenPf.add(idx); else hiddenPf.delete(idx);
      valueChart.setDatasetVisibility(valueIdx, !nowHidden);
      valueChart.setDatasetVisibility(topupIdx, !nowHidden && showTopups);
      item.classList.toggle('hidden',nowHidden);
      valueChart.update();
    });
    legendEl.appendChild(item);
  });

  // The dashed line drawn alongside every portfolio means the same thing for
  // all of them, so it is explained once, as the dashed line it is.
  if(showTopups && simResults.length){
    const note=document.createElement('div');
    note.className='legend-item legend-note'; note.style.cursor='default';
    SharedLegend.attach(note, {color:cssVar('--muted'), width:1.5, dash:[6,4]}, 'Cumulative top-ups (per portfolio)');
    legendEl.appendChild(note);
  }

  // In the first day's money a small pane under the values shows the
  // inflation they were taken through: prices since the first day, in percent.
  const D=simResults[0].real ? simResults[0].defl : null;
  const inflColor=cssVar('--muted')||'#8A93A6';   // no portfolio's colour
  if(D){
    const label='Inflation since '+monthLabel(dates[0])+' ('+DcaMoney.areaName(inflationAreaNow())+')';
    datasets.push({ label, data:D.map(d=>(1/d-1)*100), yAxisID:'yInfl',
      borderColor:inflColor, backgroundColor:'transparent', borderWidth:1.8, pointRadius:0, pointHoverRadius:4,
      tension:0.2, fill:false, _type:'infl' });
    const note=document.createElement('div');
    note.className='legend-item'; note.style.cursor='default';
    SharedLegend.attach(note, {color:inflColor, width:1.8}, label);
    legendEl.appendChild(note);
  }
  const wrap=$('valueCanvasWrap'); if(wrap) wrap.classList.toggle('has-infl', !!D);

  const yCb=v=>fmt.currency(v,true);
  const pointText=i=> i.dataset._type==='infl' ? `${i.dataset.label}: ${fmt.num(i.parsed.y,1)}%` : `${i.dataset.label}: ${fmt.currency(i.parsed.y,true)}`;
  // Drop the tick sitting exactly at the seam between the two panes.
  const dropEdgeTick=(edge)=>scale=>{ scale.ticks=scale.ticks.filter(t=>t.value!==scale[edge]); };
  const opts={
    responsive:true, maintainAspectRatio:false, animation:{duration:300}, interaction:{mode:'index',intersect:false},
    plugins:{ legend:{display:false}, tooltip:SharedChartTip.options({
      filter:item=>valueChart?valueChart.isDatasetVisible(item.datasetIndex):true,
      callbacks:{ title:ctx=>ctx[0]?.label||'', label:ctx=>'  '+pointText(ctx),
        afterBody(items){ if(items.length) $('valueHoverBox').textContent=`${items[0].label}  -  `+items.map(pointText).join('  |  '); }},
      backgroundColor:cssVar('--panel')||'#11172a', titleColor:text, bodyColor:muted, borderColor:grid, borderWidth:1, padding:10}),
      /* The shared gesture block: a category axis is bounded by its labels
         already, but nothing floors the pinch, so it carries the same floor
         every other chart on the site does. The y axis follows the x window
         too, so a zoom into the first months shows their shape rather than a
         flat line under a scale built for the final value (SharedZoom,
         shared.js). */
      zoom:SharedZoom.options({min:0,max:Math.max(0,dates.length-1),points:dates.length}),
      sharedYFit:{auto:{axes:D?['y','yInfl']:['y']}}},
    scales:{
      x:{title:{display:true,text:'Date',color:muted,font:{size:11}},ticks:{color:muted,maxTicksLimit:12,font:{size:11},callback:v=>dates[Number(v)]?.slice(0,7)||''},grid:{color:grid}},
      y:{stack:D?'valstack':undefined,stackWeight:D?3:undefined,weight:D?2:undefined,position:'left',
        title:{display:true,text:'Value'+symInBrackets(),color:muted,font:{size:11}},ticks:{color:muted,font:{size:11},callback:yCb},grid:{color:grid},
        afterBuildTicks:D?dropEdgeTick('min'):undefined}}
  };
  if(D) opts.scales.yInfl={ stack:'valstack', stackWeight:1, weight:1, position:'left',
    title:{display:true,text:'Inflation (%)',color:muted,font:{size:11}},
    ticks:{color:muted,font:{size:11},callback:v=>fmt.num(v,0)+'%'},grid:{color:grid},
    afterBuildTicks:dropEdgeTick('max') };
  if(valueChart) valueChart.destroy();
  // SharedPane (chart-kit.js) keeps each stacked pane's axis text inside its pane.
  valueChart=new Chart($('valueCanvas'),{type:'line',data:{labels:dates,datasets},options:opts,plugins:[SharedZoom.plugin,SharedPane.plugin]});
  datasets.forEach((ds,i)=>{ if(ds._type==='topup') valueChart.setDatasetVisibility(i,showTopups); });
  valueChart.update();
  $('valueHoverBox').textContent='Hover to inspect data points.';
}

/* ─── COMPOSITION CHART (stacked area for the selected portfolio) ───
   Buy-date markers used to live here; they now belong exclusively to the
   Security Prices subsection, so this chart is a clean cash/asset stack. */
function updateCompChart(){
  if(!simResults.length) return;
  const res=simResults.find(r=>r.id===activeDetailId)||simResults[0];
  const dates=res.rows.map(r=>r.date);
  const grid=cssVar('--chart-grid'), muted=cssVar('--chart-text'), text=cssVar('--text');
  const legendEl=$('compLegend'); legendEl.innerHTML='';
  const hidden=new Set();
  const isPct=compViewMode==='percent';
  const asVal=(v,total)=> isPct ? (total>0 ? v/total*100 : 0) : v;

  // Cash is the base of the stack; assets are pushed in reverse list order so the
  // first asset in the (drag-reorderable) asset list is drawn on top.
  const series=[{label:'Cash', color:cashColor(), assetId:null, data:res.rows.map(r=>asVal(r.cash,r.total))}];
  res.assets.slice().reverse().forEach(a=>series.push({label:a.name, color:assetColor(a), assetId:a.id, data:res.rows.map(r=>asVal(r.assetVals[a.id]||0, r.total))}));

  const datasets=series.map(s=>({
    label:s.label, data:s.data, borderColor:s.color, backgroundColor:s.color+'66',
    borderWidth:1.2, pointRadius:0, pointHoverRadius:4, tension:0.15, fill:true, stack:'comp'
  }));

  series.forEach((s,idx)=>{
    const item=document.createElement('div'); item.className='legend-item';
    SharedLegend.attach(item, SharedLegend.fromDataset(datasets[idx]), s.label);
    item.addEventListener('click',()=>{
      if(hidden.has(idx)) hidden.delete(idx); else hidden.add(idx);
      item.classList.toggle('hidden',hidden.has(idx));
      if(compChart){ compChart.setDatasetVisibility(idx,!hidden.has(idx)); compChart.update(); }
    });
    legendEl.appendChild(item);
  });

  const yCb = isPct ? (v=>fmt.num(v,0)+'%') : (v=>fmt.currency(v,true));
  const valFmt = isPct ? (v=>fmt.num(v,1)+'%') : (v=>fmt.currency(v,true));
  const totFmt = isPct ? (v=>fmt.num(v,0)+'%') : (v=>fmt.currency(v,true));
  const opts={
    responsive:true, maintainAspectRatio:false, animation:{duration:300}, interaction:{mode:'index',intersect:false},
    plugins:{ legend:{display:false}, tooltip:SharedChartTip.options({
      filter:item=>(compChart?compChart.isDatasetVisible(item.datasetIndex):true),
      callbacks:{ title:ctx=>ctx[0]?.label||'', label:ctx=>`  ${ctx.dataset.label}: ${valFmt(ctx.parsed.y)}`,
        afterBody(items){ if(items.length){ const tot=items.reduce((s,i)=>s+i.parsed.y,0); $('compHoverBox').textContent=`${items[0].label}  -  Total: ${totFmt(tot)}  |  `+items.map(i=>`${i.dataset.label}: ${valFmt(i.parsed.y)}`).join('  |  '); } }},
      backgroundColor:cssVar('--panel')||'#11172a', titleColor:text, bodyColor:muted, borderColor:grid, borderWidth:1, padding:10}),
      zoom:SharedZoom.options({min:0,max:Math.max(0,dates.length-1),points:dates.length}),
      /* The stack's top is what sizes this axis, so the fitter adds the
         series up per date rather than reading any one of them. In percent
         mode the axis IS the full height of the stack, 0 to 100, so it is
         left alone. */
      sharedYFit:{auto:{axes:['y'],fixed:isPct?['y']:[]}}},
    scales:{
      x:{title:{display:true,text:'Date',color:muted,font:{size:11}},ticks:{color:muted,maxTicksLimit:12,font:{size:11},callback:v=>dates[Number(v)]?.slice(0,7)||''},grid:{color:grid}},
      y:{stacked:true,min:0,max:isPct?100:undefined,title:{display:true,text:isPct?'% of Portfolio':'Value'+symInBrackets(),color:muted,font:{size:11}},ticks:{color:muted,font:{size:11},callback:yCb},grid:{color:grid}}}
  };
  if(compChart) compChart.destroy();
  compChart=new Chart($('compCanvas'),{type:'line',data:{labels:dates,datasets},options:opts,plugins:[SharedZoom.plugin]});
  compChart.update();
}

/* ─── SECURITY PRICES CHART (asset prices for the selected portfolio) ───
   Mirrors the single-asset tool's price chart: line ↔ candlestick, actual price
   for a single visible asset and base-100 normalisation when comparing two or
   more, opt-in per-asset buy-date triangles, and (for the Rule-Based method's
   tech triggers) the underlying technical indicators stacked below the price. */

// Real OHLC is used when the price feed carries it (seeded custom assets always
// do, tickers once the Worker returns it), exactly as the single-asset tool does.
// Otherwise candles are synthesised from closes: open is the prior close and the
// wicks extend a quarter of the day's move past open/close.
function buildPriceOHLC(closes){
  const o=[],h=[],l=[];
  for(let i=0;i<closes.length;i++){
    const c=closes[i], open=i===0?c:closes[i-1], move=Math.abs(c-open);
    o.push(open);
    h.push(Math.max(open,c)+move*0.25);
    l.push(Math.max(1e-6,Math.min(open,c)-move*0.25));
  }
  return { o,h,l,c:closes.slice() };
}

// Candlesticks: the simulator's plugin (../chart-kit.js, dcaCandles).

// The "Show Indicators" toggle is only meaningful when the selected portfolio runs
// the Rule-Based method with at least one technical trigger - hide it otherwise.
function priceHasTech(res){
  return !!(res && res.method==='rule-trigger' && res.assets.some(a=>a.trigger && TECH_TRIGGER_TYPES.includes(a.trigger.type)));
}
function updatePriceTechToggleVisibility(res){
  const wrap=$('priceTechToggleWrap'); if(!wrap) return;
  wrap.style.display=priceHasTech(res)?'':'none';
}

// An asset's indicator lines, from the prices its trigger read (pxRaw in the
// first day's money), with the price-grid lines deflated by D when given.
function techOf(a, D){
  const tr=a.trigger;
  const ts=SharedTA.buildTech(a.pxRaw||a.px, tr.type, tr.tech||{});
  if(!D) return ts;
  return Object.assign({}, ts, { lines: ts.lines.map(ln=> ln.axis==='osc' ? ln :
    Object.assign({}, ln, { values: ln.values.map((v,i)=> v==null ? v : v*D[i]) })) });
}
function updatePriceChart(){
  if(!simResults.length) return;
  const res=simResults.find(r=>r.id===activeDetailId)||simResults[0];
  const dates=res.rows.map(r=>r.date);
  const grid=cssVar('--chart-grid'), muted=cssVar('--chart-text'), text=cssVar('--text');
  const legendEl=$('priceLegend'); legendEl.innerHTML='';

  updatePriceTechToggleVisibility(res);

  const assets=res.assets;
  // Reset to "all visible" whenever the portfolio or its asset set changes; keep
  // the user's show/hide choices across rebuilds (theme, toggles) otherwise.
  const key=res.id+'|'+assets.map(a=>a.id).join(',');
  if(key!==priceSeriesKey){ priceHidden=new Set(); priceSeriesKey=key; }
  priceHidden=new Set([...priceHidden].filter(i=>i<assets.length));

  const visibleCount=assets.reduce((n,_,i)=>n+(priceHidden.has(i)?0:1),0);
  // Actual prices for a single visible asset (or any candlestick view); normalise
  // to base 100 only when two or more line series are compared.
  const normalize = !showCandles && visibleCount>=2;
  const priceVal=(a,price)=> normalize ? price/(a.px[0]||1)*100 : price;

  const datasets=assets.map((a,idx)=>{
    const color=assetColor(a);
    const hidden=priceHidden.has(idx);
    const item=document.createElement('div');
    item.className='legend-item'+(hidden?' hidden':'');
    // One spec for the key and the hover card: a candle where the chart draws
    // candles, the line itself where it draws a line.
    const spec = showCandles ? {type:'candle', color, fill:color} : {color, width:2.5};
    SharedLegend.attach(item, spec, a.name);
    item.addEventListener('click',()=>{
      if(priceHidden.has(idx)) priceHidden.delete(idx); else priceHidden.add(idx);
      updatePriceChart();
    });
    legendEl.appendChild(item);
    const ds={ label:a.name, hidden, legendSpec:spec,
      data:a.px.map(p=>priceVal(a,p)),
      borderColor: showCandles ? 'transparent' : color,
      backgroundColor:color+'22', borderWidth:2.5, pointRadius:0,
      pointHoverRadius:showCandles?0:5, tension:0.2, fill:false };
    if(showCandles) ds._ohlc=a.ohlc ? {o:a.ohlc.o, h:a.ohlc.h, l:a.ohlc.l, c:a.px.slice()} : buildPriceOHLC(a.px);
    return ds;
  });

  // One triangle mark for every asset, so the key explains it once.
  if(showBuyDates && assets.length){
    const note=document.createElement('div');
    note.className='legend-item'; note.style.cursor='default';
    SharedLegend.attach(note, {type:'point', color:cssVar('--muted'),
      point:{shape:'triangle', fill:cssVar('--muted'), radius:3.4}}, 'Buy date');
    legendEl.appendChild(note);
  }

  // Per-asset buy markers (▲): each asset is bought on its own days (a trigger
  // fires or a top-up deploys into it), read straight from rows[i].bought.
  if(showBuyDates){
    let gMin=Infinity, gMax=-Infinity;
    assets.forEach((a,idx)=>{ if(priceHidden.has(idx)) return; a.px.forEach(p=>{ const v=priceVal(a,p); if(v<gMin)gMin=v; if(v>gMax)gMax=v; }); });
    if(!isFinite(gMin)){ gMin=0; gMax=1; }
    const markerOffset=((gMax-gMin)||1)*0.05;
    assets.forEach((a,idx)=>{
      const color=assetColor(a);
      const aid=a.id;
      datasets.push({
        label:`${a.name} ▲ Buy`, hidden:priceHidden.has(idx),
        data:res.rows.map((r,ri)=> (Array.isArray(r.bought)&&r.bought.indexOf(aid)>=0) ? priceVal(a,a.px[ri]) - markerOffset : null),
        borderColor:color, backgroundColor:color, showLine:false, spanGaps:false,
        pointStyle:'triangle', pointRadius:2.5, pointHoverRadius:4,
        pointBorderColor:cssVar('--card-bg')||'#fff', pointBorderWidth:0.5, _marker:true
      });
    });
  }

  // Technical overlays for Rule-Based tech triggers, computed lazily while toggled
  // on. Price-axis overlays (MAs, Bollinger) share the price grid; oscillators
  // (RSI, MACD, ADX) each get their own grid stacked below, grouped by family.
  const oscGroups=new Map();
  if(showTechIndicators && priceHasTech(res)){
    assets.forEach((a,idx)=>{
      if(priceHidden.has(idx)) return;
      const tr=a.trigger;
      if(!tr || !TECH_TRIGGER_TYPES.includes(tr.type)) return;
      // The rule read the prices of each day; in the first day's money the
      // lines on the price grid are deflated with the price, so every crossing
      // stays on the day the rule saw it. Oscillators are drawn as it read them.
      const base100=a.px[0]||1;
      const ts=techOf(a, res.defl);
      const base=assetColor(a);
      const oscInfo=OSC_GROUPS[tr.type];
      ts.lines.forEach(ln=>{
        const isOsc=ln.axis==='osc'&&oscInfo;
        const yAxisID=isOsc?'yOsc_'+oscInfo.key:'y';
        if(isOsc&&!oscGroups.has(oscInfo.key)) oscGroups.set(oscInfo.key, oscInfo.name);
        if(ln.bar){
          const cols=macdHistColors(ln.values);
          datasets.push({
            type:'bar', label:`${a.name} · ${ln.name}`, hidden:false,
            data: ln.values.map(v=> v==null?null:v), yAxisID,
            backgroundColor:cols, borderColor:cols, borderWidth:0,
            categoryPercentage:1, barPercentage:1, _indicator:true, _hist:true,
            legendSpec:{type:'bar', color:cssVar('--muted'), fill:cssVar('--muted')}
          });
          return;
        }
        const dash=ln.dash==='dot'?[2,3]:ln.dash==='dash'?[7,4]:[];
        const priceAxisVal=v=> v==null?null:(normalize ? v/base100*100 : v);
        const dsi={
          label:`${a.name} · ${ln.name}`, hidden:false,
          data: isOsc ? ln.values.slice() : ln.values.map(priceAxisVal),
          yAxisID,
          borderColor:withAlpha(base, ln.fade||0.5),
          backgroundColor:'transparent', borderWidth:1.4, pointRadius:0, pointHoverRadius:3,
          borderDash:dash, tension:0.2, fill:false, spanGaps:true, _indicator:true
        };
        if(ln.bandFill){ dsi.fill='-2'; dsi.backgroundColor=withAlpha(base,0.10); }
        datasets.push(dsi);
      });
    });
  }
  // Overlay lines used to appear on the chart with nothing in the key to name
  // them. Each one now has an entry drawn from its own dataset.
  datasets.filter(ds=>ds._indicator).forEach(ds=>{
    const note=document.createElement('div');
    note.className='legend-item'; note.style.cursor='default';
    SharedLegend.attach(note, SharedLegend.specOf(ds), ds.label);
    legendEl.appendChild(note);
  });

  const oscGroupKeys=[...oscGroups.keys()];
  const hasOsc=oscGroupKeys.length>0;
  const wrap=$('priceCanvasWrap'); if(wrap) wrap.classList.toggle('has-osc', hasOsc);

  const isOscDs=ds=> typeof ds.yAxisID==='string' && ds.yAxisID.indexOf('yOsc_')===0;
  const fmtY=v=> normalize ? fmt.num(v,2)+'%' : fmt.currency(v);
  const yCallback= normalize ? (val=>fmt.num(val,1)+'%') : (val=>fmt.currency(val,true));
  const fmtPt=i=> `${i.dataset.label}: ${isOscDs(i.dataset)?fmt.num(i.parsed.y,2):fmtY(i.parsed.y)}`;
  const yTitle= normalize ? 'Normalised Price (base 100)' : 'Price'+symInBrackets();
  const sub=$('pricePfSubtitle'); if(sub) sub.textContent = showCandles ? '(OHLC candlesticks)' : (normalize ? '(normalised to 100)' : '(actual price)');

  function buildPriceOpts(){
    const dropEdgeTick=(edge)=>scale=>{ scale.ticks=scale.ticks.filter(t=>t.value!==scale[edge]); };
    const numOsc=oscGroupKeys.length;
    const scales={
      x:{title:{display:true,text:'Date',color:muted,font:{family:'inherit',size:11}},ticks:{color:muted,maxTicksLimit:12,font:{family:'inherit',size:11},callback:v=>dates[Number(v)]?.slice(0,7)||''},grid:{color:grid}},
      y:{stack:hasOsc?'pricestack':undefined,stackWeight:hasOsc?3:undefined,weight:hasOsc?numOsc+1:undefined,position:'left',title:{display:true,text:yTitle,color:muted,font:{family:'inherit',size:11}},ticks:{color:muted,font:{family:'inherit',size:11},callback:yCallback},grid:{color:grid},afterBuildTicks:hasOsc?dropEdgeTick('min'):undefined}
    };
    oscGroupKeys.forEach((k,i)=>{
      const isLast=i===numOsc-1;
      scales['yOsc_'+k]={
        stack:'pricestack',stackWeight:1,weight:numOsc-i,position:'left',
        title:{display:true,text:oscGroups.get(k),color:muted,font:{family:'inherit',size:11}},
        ticks:{color:muted,font:{family:'inherit',size:11}},grid:{color:grid},
        afterBuildTicks:scale=>{ dropEdgeTick('max')(scale); if(!isLast) dropEdgeTick('min')(scale); }
      };
    });
    return {
      responsive:true, maintainAspectRatio:false, animation:{duration:300}, interaction:{mode:'index',intersect:false},
      plugins:{ legend:{display:false}, tooltip:SharedChartTip.options({
        filter:item=>!item.dataset._marker,
        callbacks:{ title:ctx=>ctx[0]?.label||'', label:ctx=>'  '+fmtPt(ctx),
          afterBody(items){ const its=items.filter(i=>!i.dataset._marker); if(its.length) $('priceHoverBox').textContent=`${its[0].label}  -  `+its.map(fmtPt).join('  |  '); }},
        backgroundColor:cssVar('--panel')||'#11172a', titleColor:text, bodyColor:muted, borderColor:grid, borderWidth:1, padding:10}),
        zoom:SharedZoom.options({min:0,max:Math.max(0,dates.length-1),points:dates.length}),
        // Every pane follows the x window, the oscillator grids below the
        // price included, all refitted in the one pass (SharedZoom, shared.js).
        sharedYFit:{auto:{axes:['y'].concat(oscGroupKeys.map(k=>'yOsc_'+k))}}},
      scales
    };
  }

  if(priceChart) priceChart.destroy();
  // SharedPane (shared.js) keeps each stacked pane's axis text inside its pane.
  priceChart=new Chart($('priceCanvas'),{type:'line',data:{labels:dates,datasets},options:buildPriceOpts(),plugins:[SharedZoom.plugin,SharedPane.plugin]});
  priceChart.update();
  $('priceHoverBox').textContent='Hover to inspect data points.';
}

/* ─── SUMMARY TILES (one per portfolio, for comparison) ───
   Final value is shown in full (e.g. $49,241, not $49k) so small differences
   between portfolios stay visible. Advanced risk/return metrics are appended to
   each tile and revealed by the "Advanced metrics" toggle. */
function updateSummary(){
  if(optResult) return updateOptSummary();
  const sg=$('summaryGrid'); sg.innerHTML='';
  if(!simResults.length){ return; }
  // Star a winner only when it leads on all three figures its tile shows: final
  // value, net gain and ROI. With different top-ups those can disagree, and a
  // star on the biggest pot beside a smaller ROI would contradict the tile.
  const figs=simResults.map(res=>{ const l=res.rows[res.rows.length-1]; const g=l.total-l.cumTopup; return {id:res.id, v:l.total, g, r:l.cumTopup>0?g/l.cumTopup:0}; });
  const leader=key=>figs.reduce((b,f)=>f[key]>b[key]?f:b, figs[0]).id;
  const bestId=(figs.length && leader('v')===leader('g') && leader('v')===leader('r')) ? leader('v') : null;

  const advStyle=`display:${showAdvanced?'grid':'none'}`;
  simResults.forEach(res=>{
    const last=res.rows[res.rows.length-1];
    const gain=last.total-last.cumTopup;
    const roi=last.cumTopup>0?gain/last.cumTopup:0;
    const cashPct=last.total>0?last.cash/last.total:0;
    const isBest=res.id===bestId && simResults.length>1;
    const m=computeMetrics(res);
    sg.innerHTML+=`<div class="tile" style="border-left:3px solid ${pfColor(res)}">
      <div class="label">${escapeHtml(res.name)}${isBest?' <span style="color:var(--accent);font-weight:700">★</span>':''}</div>
      <div class="value">${fmt.currency(last.total)}</div>
      <div style="font-size:.75rem;color:var(--muted);margin-top:3px">Net ${fmt.currency(gain)} · ROI ${fmt.pct(roi)}</div>
      <div style="font-size:.72rem;color:var(--muted);margin-top:2px">Topped up ${fmt.currency(last.cumTopup)} · Cash ${fmt.pct(cashPct)}</div>
      <div class="adv-metrics" style="${advStyle}">
        ${metricCell('Sharpe', fmtRatio(m.sharpe), METRIC_TIPS.sharpe)}
        ${metricCell('Sortino', fmtRatio(m.sortino), METRIC_TIPS.sortino)}
        ${metricCell('CAGR (TWR)', fmtMetPct(m.cagrTwr), METRIC_TIPS.twr)}
        ${metricCell('CAGR (MWR)', fmtMetPct(m.cagrMwr), METRIC_TIPS.mwr)}
      </div>
    </div>`;
  });
  renderVerdict();
  renderAssumptions();
}

/* ─── THE ANSWER, IN ONE SENTENCE ───
   Portfolios are options a reader is weighing, so the verdict is neutral:
   which ended highest, and by how much. When they topped up different
   amounts, more money in is not a better portfolio, so it compares the return
   on what went in instead. */
// Under the verdict, in the first day's money: which money that is, and how
// far prices rose on the way.
function realNote(){
  const r=simResults[0];
  if(!r || !r.real) return '';
  const D=r.defl, rise=1/D[D.length-1]-1;
  return 'Every figure is in '+escapeHtml(monthLabel(r.rows[0].date))+' money. Consumer prices in '+
    escapeHtml(DcaMoney.areaIn(inflationAreaNow()))+' rose '+fmt.pct(rise,1)+' over the run.';
}
function renderVerdict(){
  const el=$('verdict'); if(!el || !window.SharedVerdict) return;
  if(optResult) return renderOptVerdict();
  if(!simResults.length){ SharedVerdict.set(el, null); return; }
  const num=t=>'<span class="v-num">'+escapeHtml(t)+'</span>';
  const nm=t=>'<span data-no-abbr>'+escapeHtml(t)+'</span>';
  const rows=simResults.map(res=>{ const l=res.rows[res.rows.length-1]; const g=l.total-l.cumTopup;
    return { name:res.name||'Portfolio', fin:l.total, dep:l.cumTopup, gain:g, roi:l.cumTopup>0?g/l.cumTopup:0 }; });
  if(rows.length===1){
    const r=rows[0];
    SharedVerdict.set(el, { tone:'', title: nm(r.name)+' turned '+num(fmt.currency(r.dep))+' of top-ups into '+num(fmt.currency(r.fin))+'.',
      body:realNote() });
    return;
  }
  const deps=rows.map(r=>r.dep), hi=Math.max(...deps), lo=Math.min(...deps);
  if(hi-lo <= Math.max(1, hi*0.005)){
    const sorted=rows.slice().sort((a,b)=>b.fin-a.fin), a=sorted[0], b=sorted[1], gap=a.fin-b.fin;
    const others=rows.length>2 ? ' of the '+rows.length : '';
    SharedVerdict.set(el, { tone:'',
      title: gap<0.5
        ? nm(a.name)+' and '+nm(b.name)+' ended level at '+num(fmt.currency(a.fin))+'.'
        : nm(a.name)+' ended highest'+others+' at '+num(fmt.currency(a.fin))+', '+num(fmt.currency(gap))+' more than '+nm(b.name)+'.',
      body:realNote() });
    return;
  }
  const sorted=rows.slice().sort((a,b)=>b.roi-a.roi), a=sorted[0], b=sorted[1];
  SharedVerdict.set(el, { tone:'',
    title: nm(a.name)+' earned the most on what went in: a return on investment (ROI) of '+num(fmt.pct(a.roi))+', against '+num(fmt.pct(b.roi))+' for '+nm(b.name)+'.',
    body:realNote() });
}

/* ─── WHAT THIS ASSUMES ───
   Built from the portfolios that ran: their assets, methods, fees and cash.
   A feature none of them use (a simulated asset, a reserve, the advanced
   metrics) says nothing. */
function renderAssumptions(){
  const el=$('assumptions'); if(!el) return;
  const nm=t=>'<span data-no-abbr>'+escapeHtml(t)+'</span>';
  const list=a=>a.length<2 ? a.join('') : a.slice(0,-1).join(', ')+' and '+a[a.length-1];
  const pc=v=>(+(Number(v)||0).toFixed(2))+'%';
  const ran=simResults.length ? portfolios.filter(p=>simResults.some(r=>r.id===p.id)) : portfolios;
  if(!ran.length){ el.innerHTML='<li>Add a portfolio and simulate to see what the run rests on.</li>'; return; }
  // A sweep says what it varied first; the lines below then describe what stayed
  // fixed, so a line about a swept setting is left to it.
  const items=optResult ? optAssumptionLines() : [];
  const swept=new Set(optResult ? optResult.vars.map(v=>v.key) : []);
  // Group portfolios that share a figure, so the same fact is said once.
  const byKey=(fn)=>{ const m=new Map(); ran.forEach(p=>{ const k=fn(p); if(!m.has(k)) m.set(k,[]); m.get(k).push(p); }); return m; };
  const who=(ps)=>ran.length===1 ? '' : ' in '+list(ps.map(p=>nm(p.name)));

  const assets=ran.flatMap(p=>p.assets);
  const tickers=[...new Set(assets.filter(a=>a.type==='ticker').map(a=>String(a.ticker||'').toUpperCase()).filter(Boolean))];
  const rfTickers=[...new Set(ran.filter(p=>p.rf.mode==='ticker'&&p.rf.ticker).map(p=>String(p.rf.ticker).toUpperCase()))];
  const allTk=[...new Set(tickers.concat(rfTickers))];
  if(allTk.length){
    const stooq=allTk.filter(t=>{ const e=priceCache[t]; return e && e.kind==='stock' && e.source==='stooq'; });
    const adj=allTk.filter(t=>!stooq.includes(t));
    if(adj.length) items.push('<strong>'+list(adj.map(nm))+(adj.length===1?' uses':' use')+' Yahoo Finance\'s adjusted close,</strong> so dividends and splits are folded into the price.');
    if(stooq.length) items.push('<strong>'+list(stooq.map(nm))+(stooq.length===1?' is':' are')+' from Stooq and unadjusted,</strong> so dividends are left out of the return.');
    items.push(...currencyLines(allTk, nm, list));
  }
  const sims=assets.filter(a=>a.type==='custom');
  if(sims.length){
    const seen=new Set();
    const desc=sims.filter(a=>{ const k=a.name+'|'+a.returnPct+'|'+a.stdPct; if(seen.has(k)) return false; seen.add(k); return true; })
      .map(a=>nm(a.name)+' at '+pc(a.returnPct)+' a year, '+pc(a.stdPct)+' standard deviation');
    items.push('<strong>'+(desc.length===1?'The simulated asset is one random path:':'Each simulated asset is one random path:')+'</strong> '+desc.join('; ')+
      '. Seed '+escapeHtml(String(currentRandomSeed))+' fixes it, so it is a what-if rather than a forecast.');
  }

  if(simResults.length && commonDates.length)
    items.push('<strong>'+(optResult ? 'Every run covers ' : 'Every portfolio runs ')+escapeHtml(commonDates[0])+' to '+escapeHtml(commonDates[commonDates.length-1])+'</strong>'+
      (allTk.length+sims.length>1 ? ', the trading days all of their assets share.' : '.'));

  const FILL={ 'close':'that day\'s close', 'next-open':'the next day\'s open', 'next-close':'the next day\'s close' };
  if(!swept.has('execTiming'))
    items.push('<strong>Every top-up, trigger and rebalance decides on a day\'s close</strong> and fills at '+escapeHtml(FILL[currentExecTiming]||FILL['next-open'])+'.');

  if(!swept.has('rebal.buyFee') && !swept.has('rebal.sellFee')) byKey(p=>(p.rebal.buyFee||0)+'|'+(p.rebal.sellFee||0)).forEach((ps,k)=>{
    const [b,sl]=k.split('|').map(Number);
    items.push(b||sl
      ? '<strong>Each trade'+who(ps)+' pays '+(b===sl ? pc(b)+' in fees' : pc(b)+' to buy and '+pc(sl)+' to sell')+'.</strong> There is no tax.'
      : '<strong>No fees and no tax'+who(ps)+'.</strong>');
  });

  if(!swept.has('rf.rate')) byKey(p=>p.rf.mode==='ticker' ? 't:'+String(p.rf.ticker||'').toUpperCase() : 'r:'+(p.rf.rate||0)).forEach((ps,k)=>{
    const tk=k.startsWith('t:') ? k.slice(2) : '';
    const rate=tk ? 0 : Number(k.slice(2));
    items.push('<strong>Idle cash'+who(ps)+(tk ? ' tracks '+nm(tk) : rate ? ' earns '+pc(rate)+' a year' : ' earns nothing')+'.</strong>'+
      (showAdvanced ? ' Sharpe and Sortino measure '+(ps.length===1&&ran.length===1?'the portfolio':'each')+' against it.' : ''));
  });

  ran.forEach(p=>{
    const r=p.rebal, name=ran.length===1 ? 'The portfolio' : nm(p.name);
    const per={weekly:'weekly',fortnightly:'fortnightly',monthly:'monthly',quarterly:'quarterly',yearly:'yearly'}[(p.rebalSched||{}).period]||'scheduled';
    const line={
      'towards-weight': name+' never sells.</strong> Top-ups buy only assets below target, so some cash can sit idle.',
      'constant-weight': name+' sells overweight assets to rebalance</strong> '+(r.cwTiming==='schedule' ? 'on a '+per+' schedule.' : 'at every top-up.'),
      'constant-allocation': name+' splits each top-up by its weights</strong> and never rebalances what it already holds.',
      'dynamic-momentum': name+' ranks its assets by their trailing '+(r.lookbackMonths||6)+'-month return</strong> at each top-up, so the holding behind each rank changes.',
      'rule-trigger': name+' parks top-ups in '+((r.reserveMode||'cash')==='asset' ? 'its reserve asset' : 'cash')+'</strong> until an asset\'s own trigger fires.'
    }[r.method];
    if(line) items.push('<strong>'+line);
  });
  const infl=inflationLine();
  if(infl) items.push(infl);

  el.innerHTML=items.map(t=>'<li>'+t+'</li>').join('');
}
// The base currency and what each ticker is converted from, for What this
// assumes. Shared in shape with the single-asset tool's.
function currencyLines(tickers, nm, list){
  const out=[], conv=tickers.filter(t=>DcaMoney.needsConversion(quoteOf(t), baseCurrency));
  if(!conv.length){
    // Said only where a reader could wonder: another base, or a ticker abroad.
    if(baseCurrency!=='USD' || tickers.some(t=>/[.]/.test(t)))
      out.push('<strong>Every amount is in '+escapeHtml(baseCurrency)+',</strong> the currency '+list(tickers.map(nm))+(tickers.length===1?' trades':' trade')+' in, so nothing is converted.');
    return out;
  }
  const by={};
  conv.forEach(t=>{ const q=quoteOf(t); (by[q]=by[q]||[]).push(t); });
  const from=Object.keys(by).map(q=>list(by[q].map(nm))+' from '+escapeHtml(DcaMoney.quoteLabel(q)));
  const notes=Object.keys(by).map(q=>DcaMoney.fxInfo(q)||{}).concat([DcaMoney.fxInfo(baseCurrency)||{}]);
  const src=notes.some(n=>n.note==='bundled') ? ' Live rates could not be reached, so the monthly rates bundled with this page stand in.' :
    notes.some(n=>n.note==='stale') ? ' Live rates could not be reached, so the rates kept from an earlier visit are used.' : '';
  out.push('<strong>Prices are converted into '+escapeHtml(baseCurrency)+' at each day\'s exchange rate</strong> (central bank reference rates): '+from.join('; ')+
    ', so each result carries the currency\'s moves and every rule reads the converted price.'+src);
  const guessed=conv.filter(t=>!quoteOverrides[t] && !(priceCache[t] && DcaMoney.cleanQuote(priceCache[t].currency)));
  if(guessed.length) out.push('<strong>'+(guessed.length===1 ? nm(guessed[0])+'\'s currency is read from its exchange suffix.' : 'The currencies of '+list(guessed.map(nm))+' are read from their exchange suffixes.')+
    '</strong> If one is wrong, change it under Loaded assets on the Data tab.');
  return out;
}
// Adjust for Inflation: whose prices, from where, and up to when.
function inflationLine(){
  const r=simResults[0];
  if(!r || !r.real) return '';
  const area=inflationAreaNow(), info=DcaMoney.cpiInfo(area)||{};
  const who=info.src==='Eurostat' ? 'Eurostat\'s harmonised index' : info.src==='bundled' ? 'the index bundled with this page' : 'the IMF\'s index';
  const last=info.last ? monthLabel(info.last+'-01') : '';
  const days=r.rows, past=info.last && days[days.length-1].date.slice(0,7)>info.last;
  return '<strong>Figures are in '+escapeHtml(monthLabel(days[0].date))+' money,</strong> deflated by consumer prices in '+escapeHtml(DcaMoney.areaIn(area))+' ('+who+
    (last ? ', published to '+escapeHtml(last) : '')+')'+(past ? ', rising at the pace of its last 12 months after that.' : '.')+
    (info.note==='stale' ? ' The live source could not be reached, so the index kept from an earlier visit is used.' : '');
}

/* ─── DETAILED BREAKDOWN (start, events & end snapshots for the selected portfolio) ─── */
// Pick the rows worth showing: the very first day (start of simulation), every day an
// event occurred (a top-up, a rebalance or a trigger deployment), and the very last
// day (end of simulation). Endpoints are tagged so they stand out from event rows.
function breakdownRows(rows){
  if(!rows.length) return [];
  const out=[]; const lastIdx=rows.length-1;
  rows.forEach((r,i)=>{
    let tag='';
    if(i===0) tag='start';
    else if(i===lastIdx) tag='final';
    if(i===0 || i===lastIdx || (r.event && r.event.length)) out.push({row:r, tag});
  });
  return out;
}
function updateTable(){
  const head=$('compHead'), body=$('compBody');
  if(!simResults.length){ return; }
  const res=simResults.find(r=>r.id===activeDetailId)||simResults[0];
  // Interest and Fees are running totals, so any row closes on its own:
  // Portfolio Value - Deposited - Interest + Fees is what the market added.
  head.innerHTML=`<tr><th>Date</th><th>Decided</th><th>Event</th><th class="cash-cell">Cash</th>${res.assets.map(a=>`<th>${escapeHtml(a.name)}</th>`).join('')}<th>Deposited</th><th>Interest</th><th>Fees</th><th>Portfolio Value</th></tr>`;
  const rows=breakdownRows(res.rows);
  body.innerHTML=rows.map(({row:r,tag})=>{
    const label=tag?`<span class="detail-row-tag">${tag}</span>`:'';
    const evt=r.event||(tag?(tag==='start'?'Start of simulation':'End of simulation'):'');
    return `<tr${tag?' class="detail-endpoint"':''}><td>${r.date}${label}</td><td>${r.decided||'—'}</td><td>${evt}</td><td class="cash-cell">${fmt.currency(r.cash)}</td>${res.assets.map(a=>`<td>${fmt.currency(r.assetVals[a.id]||0)}</td>`).join('')}<td>${fmt.currency(r.cumTopup)}</td><td>${fmt.currency(r.interest)}</td><td>${fmt.currency(r.fees)}</td><td>${fmt.currency(r.total)}</td></tr>`;
  }).join('');
}

// One selector updates every Detailed Breakdown subsection for the chosen portfolio.
function pickDetailPf(id){
  activeDetailId=id;
  ['detailPfSelect', 'pricePfSelect'].forEach(s=>{ if($(s)) $(s).value=String(id); });
  updatePriceChart(); updateCompChart(); updateTable();
}
$('detailPfSelect').addEventListener('change',e=>pickDetailPf(parseInt(e.target.value,10)));
$('pricePfSelect').addEventListener('change',e=>pickDetailPf(parseInt(e.target.value,10)));

$('showAdvancedToggle').addEventListener('change',e=>{
  showAdvanced=e.target.checked;
  renderAssumptions();
  // Toggle visibility in place - metrics are already rendered in each tile.
  document.querySelectorAll('#summaryGrid .adv-metrics').forEach(el=>{ el.style.display=showAdvanced?'grid':'none'; });
});

/* Composition chart view mode: dollar value vs % of portfolio */
document.querySelectorAll('#compViewToggle .seg-btn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    if(compViewMode===btn.dataset.cv) return;
    compViewMode=btn.dataset.cv;
    document.querySelectorAll('#compViewToggle .seg-btn').forEach(b=>b.classList.toggle('active', b===btn));
    if(simResults.length) updateCompChart();
  });
});

/* ─── SECURITY PRICES CHART TOGGLES ─── */
$('priceCandleToggle').addEventListener('change',e=>{ showCandles=e.target.checked; if(simResults.length) updatePriceChart(); });
$('priceBuyDateToggle').addEventListener('change',e=>{ showBuyDates=e.target.checked; if(simResults.length) updatePriceChart(); });
$('priceTechToggle').addEventListener('change',e=>{ showTechIndicators=e.target.checked; if(simResults.length) updatePriceChart(); });
$('priceResetZoom').addEventListener('click',()=>{ if(priceChart) priceChart.resetZoom(); });
$('priceCanvas').addEventListener('mouseleave',()=>{ $('priceHoverBox').textContent='Hover to inspect data points.'; });

/* Sanitise CSV text to plain ASCII so spreadsheets never render mojibake
   (â€” / Î” / âˆ’). Cosmetic glyphs are deleted; functional glyphs are replaced
   with a safe ASCII equivalent that preserves their meaning:
     - minus sign (−) and en dash (–) → "-"   (negative values stay negative)
     - delta (Δ)                      → "Delta"
     - emoji / pictographs            → removed (cosmetic)
     - em dash, figure dash, bar      → removed (cosmetic separators) */
function cleanCSV(text){
  return String(text||'')
    .replace(/[–−]/g, '-')
    .replace(/Δ/g, 'Delta')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE00}-\u{FE0F}\u{1F1E6}-\u{1F1FF}]/gu, '')
    .replace(/[ \t]*[‒—―][ \t]*/g, ' ');
}

/* ─── CSV EXPORT (full daily, selected table portfolio) ─── */
$('downloadBtn').addEventListener('click',()=>{
  if(!simResults.length){ showWarning('Run a simulation first.'); return; }
  const res=simResults.find(r=>r.id===activeDetailId)||simResults[0];
  // Units and price per asset make every value in the file re-derivable
  // (value = units x price, PortfolioValue = Cash + Invested), and the running
  // Interest and Fees close the books against CumulativeTopups.
  const q=v=>{ const t=String(v); return /[",\n]/.test(t) ? '"'+t.replace(/"/g,'""')+'"' : t; };
  const header=['Date','Decided','Event','Cash',...res.assets.flatMap(a=>[a.name+' Units', a.name+' Price', a.name]),'Invested','PortfolioValue','CumulativeTopups','CumulativeInterest','CumulativeFees'];
  // The money every amount is in, as the single-asset tool's file says it.
  const lines=['# Amounts in '+moneyUnit(), header.map(q).join(',')];
  res.rows.forEach((r,ri)=>{
    const row=[r.date, r.decided||'', q(r.event||''), r.cash.toFixed(2),
      ...res.assets.flatMap(a=>[(r.units?r.units[a.id]:0).toFixed(8), Number.isFinite(a.px[ri])?a.px[ri].toFixed(4):'', (r.assetVals[a.id]||0).toFixed(2)]),
      r.invested.toFixed(2), r.total.toFixed(2), r.cumTopup.toFixed(2), r.interest.toFixed(2), r.fees.toFixed(2)];
    lines.push(row.join(','));
  });
  const blob=new Blob([cleanCSV(lines.join('\n'))],{type:'text/csv'});
  const safe=res.name.replace(/[^a-z0-9]+/gi,'-').toLowerCase();
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='portfolio-dca-'+safe+'.csv';
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
});

/* ─── SAVE / LOAD SETTINGS (download/upload the whole configuration as JSON) ───
   Persists every portfolio (assets, weights, schedules, rebalancing, triggers)
   plus the global settings so a user can resume later. Price history is NOT
   saved — it lives in the shared cache and re-fetches on the next run. */
function buildSettingsObj(){
  const clean=JSON.parse(JSON.stringify(portfolios));
  // Prices (and their OHLC candles) re-fetch on run, so a file carries none.
  clean.forEach(p=>{ (p.assets||[]).forEach(a=>{ delete a.priceData; delete a.px; delete a.ohlc; delete a.loaded; delete a.open; }); delete p._rfData; });
  return {
    app:'dca-portfolio', version:1, savedAt:new Date().toISOString(),
    global:{
      baseCurrency: baseCurrency,
      // The symbol the base was drawn with before it converted, for anything
      // that still reads it; baseCurrency wins wherever both are read.
      currencySymbol: DcaMoney.legacySymbol(baseCurrency),
      adjustInflation: showReal,
      inflationCountry: inflationArea,
      ...(Object.keys(quoteOverrides).length ? { quoteCurrency: Object.assign({}, quoteOverrides) } : {}),
      randomSeed: currentRandomSeed,
      execTiming: currentExecTiming,
      startDate: $('startDate').value,
      endDate: $('endDate').value,
      tickerPool: ($('tickerPoolInput')||{}).value || '',
      simPool: JSON.parse(JSON.stringify(simPool))
    },
    activePortfolioId,
    portfolios: clean,
    // Optimise mode rides along only while it is on, so a file without it (every
    // file saved before it existed) opens comparing portfolios, as it always did.
    ...(optVars.length ? { optimise:{ vars:optVars.map(v=>Object.assign({}, v)), metric:optMetricKey(), pick:optPick.slice(0, optVars.length),
      ...(optResult && optAutoCtl.auto()>=0 ? { auto:optAutoCtl.auto() } : {}) } } : {})
  };
}
// The money a file or link describes. A file from before the base currency
// existed names only the symbol its figures were drawn with: that symbol says
// which base it meant (../money.js, baseFromSymbol), so '$' over DHHF.AX opens
// in Australian dollars and nothing is converted that was not before. With no
// symbol either, the first ticker's own currency is the base. Inflation stays
// off and follows the base unless the file says otherwise.
function readMoneySettings(g, pfs){
  quoteOverrides={};
  const qc=g.quoteCurrency;
  if(qc && typeof qc==='object') Object.keys(qc).slice(0,200).forEach(k=>{
    const tk=String(k).trim().toUpperCase(), q=DcaMoney.cleanQuote(qc[k]);
    if(AGENT_TICKER_RE.test(tk) && q) quoteOverrides[tk]=q;
  });
  const first=(Array.isArray(pfs) ? pfs : []).flatMap(p=>(p && Array.isArray(p.assets)) ? p.assets : [])
    .find(a=>a && a.type==='ticker' && a.ticker);
  const fq=first ? quoteOf(first.ticker) : '';
  let base=String(g.baseCurrency==null ? '' : g.baseCurrency).trim().toUpperCase();
  if(!DcaMoney.isBase(base)){
    const sym=g.currencySymbol==null ? '' : String(g.currencySymbol).trim();
    base = DcaMoney.isBase(sym.toUpperCase()) ? sym.toUpperCase()
      : DcaMoney.baseFromSymbol(window.SharedCurrency ? SharedCurrency.toSymbol(sym, sym) : sym, fq);
  }
  setBase(base);
  const on=g.adjustInflation;
  showReal = on===true || on===1 || /^(true|1|on|yes)$/i.test(String(on==null?'':on));
  $('adjustInflation').checked=showReal;
  inflationArea = DcaMoney.isArea(g.inflationCountry) ? g.inflationCountry : 'auto';
  $('inflationCountry').value=inflationArea;
}
// The swept settings a file or link carries. Anything unreadable is dropped
// rather than guessed at; a setting the portfolio no longer offers is dropped
// later, by pruneOptVars, once the portfolio is loaded, which also keeps the
// first two that still apply.
function readOptVars(o){
  if(!o || !Array.isArray(o.vars)) return [];
  const seen=new Set(), out=[];
  o.vars.forEach(v=>{
    if(!v || typeof v.key!=='string' || seen.has(v.key) || out.length>=8) return;
    seen.add(v.key);
    const r={ key:v.key, start:v.start, end:v.end, steps:optClamp(parseInt(v.steps,10)||11, 2, OPT_MAX_STEPS) };
    if(Array.isArray(v.pick)) r.pick=v.pick.filter(x=>typeof x==='string' || typeof x==='number').slice(0, OPT_MAX_STEPS);
    if(v.slack!=null) r.slack=(v.slack==='even' || !isFinite(+v.slack)) ? 'even' : +v.slack;
    out.push(r);
  });
  return out;
}
// Rebuild one portfolio from a saved snapshot, merging onto current defaults so
// older files still get any newer fields, and clearing transient/cache fields.
function normalizeLoadedPortfolio(src, idx){
  // A file without colours would otherwise give every portfolio the first
  // palette colour, and two lines on one chart would be indistinguishable.
  const base=makePortfolio(src.name, src.colorHex);
  base.id = src.id||base.id;
  base.name = src.name||base.name;
  base.colorSlot = Number.isInteger(src.colorSlot) && src.colorSlot>=0 ? src.colorSlot : (idx||0);
  base.colorHex = pickedColor(src.colorHex);
  base.assetIdCounter = src.assetIdCounter||0;
  base.topup = Object.assign({}, base.topup, src.topup);
  base.topupSched = Object.assign({}, base.topupSched, src.topupSched);
  base.rf = Object.assign({}, base.rf, src.rf);
  base.rebal = Object.assign({}, base.rebal, src.rebal);
  base.rebalSched = Object.assign({}, base.rebalSched, src.rebalSched);
  base.assets = (src.assets||[]).map((a,idx)=>({
    id: a.id!=null?a.id:(idx+1), type:a.type||'custom', ticker:a.ticker||'', name:a.name||a.ticker||'Asset',
    colorSlot:Number.isInteger(a.colorSlot) && a.colorSlot>=0 ? a.colorSlot : idx, colorHex:pickedColor(a.colorHex),
    weight:a.weight!=null?a.weight:0,
    returnPct:a.returnPct!=null?a.returnPct:8, stdPct:a.stdPct!=null?a.stdPct:15,
    trigger: a.trigger ? Object.assign(makeDefaultTrigger(), a.trigger, {tech:Object.assign(Object.assign({},TRIGGER_TECH_DEFAULTS), a.trigger.tech||{})}) : makeDefaultTrigger(),
    loaded:false, open:false, priceData:null, px:null
  }));
  return base;
}
function importSettings(obj){
  if(!obj || obj.app!=='dca-portfolio'){ showWarning('That file is not a Portfolio DCA Simulator settings file.'); return; }
  const g=obj.global||{};
  readMoneySettings(g, obj.portfolios);
  if(g.randomSeed!=null){ $('randomSeed').value=g.randomSeed; currentRandomSeed=sanitizeSeed(g.randomSeed); }
  // A file saved before Trade at existed reopens on the default.
  currentExecTiming=SharedTA.EXEC_MODES.includes(g.execTiming)?g.execTiming:DEFAULT_EXEC_TIMING;
  $('execTiming').value=currentExecTiming;
  if(g.startDate) $('startDate').value=g.startDate;
  if(g.endDate) $('endDate').value=g.endDate;
  if(g.tickerPool!=null){ const inp=$('tickerPoolInput'); if(inp) inp.value=g.tickerPool; }
  if(Array.isArray(g.simPool)){ simPool=g.simPool.filter(x=>x&&x.name).map(x=>({name:x.name, returnPct:Number(x.returnPct)||0, stdPct:Math.max(0,Number(x.stdPct)||0)})); persistSimPool(); renderPoolChips(); refreshAssetPoolSelect(); }
  portfolios=(obj.portfolios||[]).map((src,idx)=>normalizeLoadedPortfolio(src,idx));
  simResults=[]; simRaw=[]; ranInputs=null; commonDates=[];
  optVars=readOptVars(obj.optimise); optResult=null; setBoardMode(); closeOptModal();
  optPickWanted=(obj.optimise && Array.isArray(obj.optimise.pick)) ? obj.optimise.pick.map(n=>parseInt(n,10)) : null;
  // Auto, where the file left a picker playing; a file without it opens still.
  optAutoWanted=(obj.optimise && Number.isInteger(obj.optimise.auto)) ? obj.optimise.auto : -1;
  if(obj.optimise && OPT_METRICS[obj.optimise.metric]) $('optMetric').value=obj.optimise.metric;
  markFresh();
  portfolioIdCounter = portfolios.reduce((m,p)=>Math.max(m, p.id||0), 0);
  activePortfolioId = (obj.activePortfolioId!=null && portfolios.some(p=>p.id===obj.activePortfolioId)) ? obj.activePortfolioId : (portfolios[0]?portfolios[0].id:null);
  hideWarning();
  loadControlsFromActive(); renderPortfolioList(); renderPfSelectors();
  // Returned, so an embedded chart (SharedShare) waits for the prices.
  return runSimulation();
}
// The file keeps its own 'dca-portfolio' format, so files saved before the
// buttons moved to the Quick Start row still open.
SharedScenario.mount('.quick-start-row', {
  tool:'dcasimulator-portfolio', filename:'portfolio-dca-settings.json',
  save: buildSettingsObj, load: importSettings,
  onError: msg=>showWarning(msg)
});
// An embedded chart never calls the Worker (shared.js), so the prices the
// scenario draws ride in its link and go into the frame's cache first.
// The money rides beside them (m): each ticker's currency where the data named
// it, and the exchange rates and consumer prices the run was counted at, so
// the frame converts and deflates exactly as the reader's page did. A link
// with nothing to convert and inflation off carries none of it, as before.
SharedShare.data({
  save: ()=>{
    const tks=[...new Set(portfolios.flatMap(p=>
      p.assets.filter(a=>a.type==='ticker'&&a.ticker).map(a=>a.ticker)
        .concat(p.rf.mode==='ticker'&&p.rf.ticker ? [p.rf.ticker] : [])).map(t=>String(t).toUpperCase()))];
    const start=$('startDate').value, end=$('endDate').value;
    const d=SharedYF.snapCache(priceCache, tks, start, end);
    const conv=tks.filter(t=>DcaMoney.needsConversion(quoteOf(t), baseCurrency));
    const q={};
    tks.forEach(t=>{ const c=priceCache[t] && DcaMoney.cleanQuote(priceCache[t].currency); if(c) q[t]=c; });
    const m=DcaMoney.snap(conv.length ? conv.map(quoteOf).concat([baseCurrency]) : [], showReal ? [inflationAreaNow()] : [], start, end);
    if(m || Object.keys(q).length) d.m=Object.assign({}, m||{}, Object.keys(q).length ? { q } : {});
    return d;
  },
  load: d=>{
    SharedYF.restoreCache(priceCache, d);
    const m=d && d.m;
    if(!m || typeof m!=='object') return;
    DcaMoney.restore(m);
    if(m.q && typeof m.q==='object') Object.keys(m.q).forEach(t=>{
      const c=DcaMoney.cleanQuote(m.q[t]);
      if(c && priceCache[t]) priceCache[t].currency=c;
    });
  }
});

/* ─── CHART PNG EXPORT ─── */
/* Exports are drawn from the chart at its desktop size, whatever the screen
   (SharedExport in shared.js), so a phone exports the same picture a laptop does. */
function exportChartPng(canvasId){
  var args = arguments;
  return SharedExport.atDesktopSize(canvasId, function(){ return exportChartPngAtSize.apply(null, args); });
}
function exportChartPngAtSize(canvasId, filename, chartTitle, legendId, download=true){
  const src=$(canvasId); if(!src) return null;
  const dpr=window.devicePixelRatio||1, OUT=3;
  const chartW=Math.round(src.width/dpr*OUT), chartH=Math.round(src.height/dpr*OUT);
  const isLight=document.body.classList.contains('light');
  const bg=isLight?'#ffffff':'#0F1728', fg=isLight?'#14203A':'#EAF1FF', FONT='"DM Sans", sans-serif';
  // Each entry keeps the mark it is drawn with, so the exported key is the
  // page's key rather than a row of identical dots.
  const items=legendId?SharedLegend.itemsOf(legendId):[];
  const titleH=chartTitle?Math.round(40*OUT):0;
  // The key wraps onto as many rows as it needs, and the watermark keeps a
  // strip of its own beneath it rather than sharing the legend's.
  const markW=SharedLegend.W*OUT, legGap=Math.round(7*OUT), legPad=Math.round(20*OUT);
  const legMargin=Math.round(16*OUT), legRowH=Math.round(22*OUT), wmH=Math.round(26*OUT);
  const legMeasure=document.createElement('canvas').getContext('2d');
  legMeasure.font=`500 ${Math.round(11*OUT)}px ${FONT}`;
  const legendRows=items.length
    ? SharedLegend.layout(items, s=>legMeasure.measureText(s).width, chartW-legMargin*2, markW, legGap, legPad)
    : [];
  const legendH=legendRows.length?legendRows.length*legRowH+Math.round(8*OUT):0;
  const tmp=document.createElement('canvas'); tmp.width=chartW; tmp.height=chartH+titleH+legendH+wmH;
  const ctx=tmp.getContext('2d');
  ctx.fillStyle=bg; ctx.fillRect(0,0,tmp.width,tmp.height);
  if(chartTitle){ ctx.font=`700 ${Math.round(14*OUT)}px ${FONT}`; ctx.fillStyle=fg; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(chartTitle,tmp.width/2,titleH/2); }
  ctx.drawImage(src,0,titleH,chartW,chartH);
  if(legendRows.length){
    const ly=titleH+chartH+Math.round(4*OUT);
    ctx.font=`500 ${Math.round(11*OUT)}px ${FONT}`; ctx.textBaseline='middle';
    legendRows.forEach((row,ri)=>{
      let x=Math.max(legMargin,(tmp.width-row.width)/2); const cy=ly+legRowH*ri+legRowH/2;
      row.items.forEach(it=>{ SharedLegend.paint(ctx,it.swatch||{color:it.color},x,cy,OUT); x+=markW+legGap; ctx.fillStyle=fg; ctx.textAlign='left'; ctx.fillText(it.label,x,cy); x+=ctx.measureText(it.label).width+legPad; });
    });
  }
  ctx.save(); ctx.globalAlpha=0.22; ctx.font=`500 ${Math.round(11*OUT)}px ${FONT}`; ctx.fillStyle='#1a1a1a'; ctx.textAlign='right'; ctx.textBaseline='bottom';
  const wmText='Made using tool.adjiebrotots.com/dcasimulator/portfolio';
  const wmX=tmp.width-Math.round(12*OUT), wmY=tmp.height-Math.round(12*OUT), wmTextW=ctx.measureText(wmText).width, wmLogoSize=Math.round(13*OUT);
  if(wmLogoImg.complete&&wmLogoImg.naturalWidth) ctx.drawImage(wmLogoImg, wmX-wmTextW-Math.round(4*OUT)-wmLogoSize, wmY-wmLogoSize+Math.round(2*OUT), wmLogoSize, wmLogoSize);
  ctx.fillText(wmText,wmX,wmY); ctx.restore();
  if(download){ const a=document.createElement('a'); a.href=tmp.toDataURL('image/png'); a.download=filename; document.body.appendChild(a); a.click(); a.remove(); }
  return tmp;
}

/* ─── CHART SVG EXPORT ───
   Wraps the Chart.js canvas as a raster <image> inside a vector SVG, then adds a
   real vector title, legend swatches/labels and the watermark around it, so the
   download stays crisp at the chart frame and is drop-in for slides/docs. */
/* Exports are drawn from the chart at its desktop size, whatever the screen
   (SharedExport in shared.js), so a phone exports the same picture a laptop does. */
function downloadChartSvg(canvasId){
  var args = arguments;
  return SharedExport.atDesktopSize(canvasId, function(){ return downloadChartSvgAtSize.apply(null, args); });
}
function downloadChartSvgAtSize(canvasId, filename, chartTitle, legendId){
  const srcC=$(canvasId); if(!srcC) return;
  const dpr=window.devicePixelRatio||1;
  const chartW=Math.round(srcC.width/dpr), chartH=Math.round(srcC.height/dpr);
  const isLight=document.body.classList.contains('light');
  const bg=isLight?'#ffffff':'#0F1728', fg=isLight?'#14203A':'#EAF1FF';
  const FONT='DM Sans, sans-serif';
  const items=legendId?SharedLegend.itemsOf(legendId):[];
  const titleH=chartTitle?40:0;
  const markW=SharedLegend.W, legGap=7, legPad=20, legMargin=16, legRowH=22, wmH=26;
  const legMeasure=document.createElement('canvas').getContext('2d');
  legMeasure.font='500 11px DM Sans, sans-serif';
  const legendRows=items.length
    ? SharedLegend.layout(items, s=>legMeasure.measureText(s).width, chartW-legMargin*2, markW, legGap, legPad)
    : [];
  const legendH=legendRows.length?legendRows.length*legRowH+8:0;
  const svgW=chartW, svgH=chartH+titleH+legendH+wmH;
  const NS='http://www.w3.org/2000/svg', xl='http://www.w3.org/1999/xlink';
  const svg=document.createElementNS(NS,'svg');
  svg.setAttribute('xmlns',NS); svg.setAttribute('xmlns:xlink',xl);
  svg.setAttribute('width',svgW); svg.setAttribute('height',svgH); svg.setAttribute('viewBox',`0 0 ${svgW} ${svgH}`);
  const bgRect=document.createElementNS(NS,'rect'); bgRect.setAttribute('width',svgW); bgRect.setAttribute('height',svgH); bgRect.setAttribute('fill',bg); svg.appendChild(bgRect);
  if(chartTitle){
    const t=document.createElementNS(NS,'text');
    t.setAttribute('x',svgW/2); t.setAttribute('y',titleH/2);
    t.setAttribute('text-anchor','middle'); t.setAttribute('dominant-baseline','middle');
    t.setAttribute('font-family',FONT); t.setAttribute('font-size','14'); t.setAttribute('font-weight','700'); t.setAttribute('fill',fg);
    t.textContent=chartTitle; svg.appendChild(t);
  }
  const img=document.createElementNS(NS,'image');
  img.setAttribute('x',0); img.setAttribute('y',titleH); img.setAttribute('width',chartW); img.setAttribute('height',chartH);
  // Plain href first: SVG 2 viewers (and some converters) ignore xlink:href,
  // which left the chart blank with only the title, legend and logo showing.
  const chartHref=srcC.toDataURL('image/png');
  img.setAttribute('href',chartHref); img.setAttributeNS(xl,'href',chartHref); svg.appendChild(img);
  const mc=document.createElement('canvas').getContext('2d'); mc.font='500 11px DM Sans, sans-serif';
  legendRows.forEach((row,ri)=>{
    let x=Math.max(legMargin,(svgW-row.width)/2);
    const cy=titleH+chartH+4+legRowH*ri+legRowH/2;
    row.items.forEach(it=>{
      svg.appendChild(SharedLegend.svgNode(it.swatch||{color:it.color}, x, cy, 1));
      x+=markW+legGap;
      const lt=document.createElementNS(NS,'text'); lt.setAttribute('x',x); lt.setAttribute('y',cy); lt.setAttribute('dominant-baseline','middle');
      lt.setAttribute('font-family',FONT); lt.setAttribute('font-size','11'); lt.setAttribute('font-weight','500'); lt.setAttribute('fill',fg);
      lt.textContent=it.label; svg.appendChild(lt);
      x+=legMeasure.measureText(it.label).width+legPad;
    });
  });
  // Watermark: logo + wordmark, bottom-right (matches the PNG export wording).
  const wmText='Made using tool.adjiebrotots.com/dcasimulator/portfolio';
  const wmTextW=mc.measureText(wmText).width, wmLogoSize=13;
  const wt=document.createElementNS(NS,'text');
  wt.setAttribute('x',svgW-12); wt.setAttribute('y',svgH-11); wt.setAttribute('text-anchor','end');
  wt.setAttribute('font-family',FONT); wt.setAttribute('font-size','11'); wt.setAttribute('font-weight','500'); wt.setAttribute('fill','#1a1a1a'); wt.setAttribute('opacity','0.22');
  wt.textContent=wmText; svg.appendChild(wt);
  const wmLogo=document.createElementNS(NS,'image');
  wmLogo.setAttribute('href',WM_LOGO_SRC); wmLogo.setAttributeNS(xl,'href',WM_LOGO_SRC);
  wmLogo.setAttribute('width',wmLogoSize); wmLogo.setAttribute('height',wmLogoSize);
  wmLogo.setAttribute('x',svgW-12-wmTextW-4-wmLogoSize); wmLogo.setAttribute('y',svgH-12-wmLogoSize+2); wmLogo.setAttribute('opacity','0.22');
  svg.appendChild(wmLogo);
  const xml='<?xml version="1.0" encoding="utf-8"?>\n'+new XMLSerializer().serializeToString(svg);
  const blob=new Blob([xml],{type:'image/svg+xml;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a'); a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

function detailRes(){ return simResults.find(r=>r.id===activeDetailId)||simResults[0]||null; }
function compTitle(){ const res=detailRes(); return 'Composition Over Time'+(res?': '+res.name:''); }
function priceTitle(){ const res=detailRes(); const sub=$('pricePfSubtitle'); const note=sub&&sub.textContent?' '+sub.textContent.trim():''; return 'Security Prices'+(res?': '+res.name:'')+note; }

/* The value card holds either chart: the comparison, a one-setting sweep (both
   Chart.js) or a two-setting surface (Plotly), so its buttons ask which. */
const valueFile=ext=>(optResult?'portfolio-optimisation':'portfolio-value')+'.'+ext;
$('valuePngBtn').addEventListener('click',()=>{
  if(surfaceOnBoard()) return withSurfaceMarks(()=>Plotly.downloadImage('optSurface', Object.assign({format:'png', filename:'portfolio-optimisation', scale:3}, OPT_SURFACE_EXPORT_SIZE)));
  exportChartPng('valueCanvas',valueFile('png'),valueChartTitle(),'valueLegend');
});
/* While a picker is on Auto, the two charts it moves download and copy as a
   GIF of the loop, one frame per tested value (opt-auto.js); the frames are
   the PNG export of each. */
function optGifProgress(boxId){ return p=>{ const b=$(boxId); if(b) b.textContent='Making the GIF… '+Math.round(p*100)+'%'; }; }
function exportChartOrGif(canvasId, file, title, legendId, boxId){
  if(optAutoCtl.auto()<0) return exportChartPng(canvasId, file+'.png', title(), legendId);
  if(optAutoCtl.busy()) return;
  optAutoCtl.downloadGif(()=>exportChartPng(canvasId, '', title(), legendId, false), file+'.gif', optGifProgress(boxId))
    .then(()=>{ $(boxId).textContent='GIF saved, one frame per tested value.'; },
          e=>{ $(boxId).textContent='Hover to inspect data points.'; showWarning('The GIF could not be made: '+(e && e.message || e)); });
}
function copyChartOrGif(canvasId, title, legendId, boxId, btn){
  const png=()=>exportChartPng(canvasId, '', title(), legendId, false);
  if(optAutoCtl.auto()<0 || optAutoCtl.busy()) return SharedShare.copyImage(png, btn);
  SharedShare.copyImage(png, btn, {
    gif:()=>optAutoCtl.gif(()=>exportChartPng(canvasId, '', title(), legendId, false), optGifProgress(boxId)),
    onDone:kind=>{ $(boxId).textContent = kind==='gif' ? 'Copied the animated GIF.'
      : 'Copied a still of this frame, with the GIF for apps that paste web content. Download as GIF saves the animation.'; }
  });
}
$('compPngBtn').addEventListener('click',()=>exportChartOrGif('compCanvas','portfolio-composition',compTitle,'compLegend','compHoverBox'));
$('pricePngBtn').addEventListener('click',()=>exportChartOrGif('priceCanvas','portfolio-security-prices',priceTitle,'priceLegend','priceHoverBox'));
$('valueCopyBtn').addEventListener('click',()=>{
  if(surfaceOnBoard()) return SharedShare.copyImage(()=>withSurfaceMarks(()=>Plotly.toImage('optSurface', Object.assign({format:'png', scale:3}, OPT_SURFACE_EXPORT_SIZE))), $('valueCopyBtn'));
  SharedShare.copyImage(()=>exportChartPng('valueCanvas','',valueChartTitle(),'valueLegend',false),$('valueCopyBtn'));
});
$('compCopyBtn').addEventListener('click',()=>copyChartOrGif('compCanvas',compTitle,'compLegend','compHoverBox',$('compCopyBtn')));
$('priceCopyBtn').addEventListener('click',()=>copyChartOrGif('priceCanvas',priceTitle,'priceLegend','priceHoverBox',$('priceCopyBtn')));

$('valueSvgBtn').addEventListener('click',()=>{
  if(surfaceOnBoard()) return withSurfaceMarks(()=>Plotly.downloadImage('optSurface', Object.assign({format:'svg', filename:'portfolio-optimisation'}, OPT_SURFACE_EXPORT_SIZE)));
  downloadChartSvg('valueCanvas',valueFile('svg'),valueChartTitle(),'valueLegend');
});
$('compSvgBtn').addEventListener('click',()=>downloadChartSvg('compCanvas','portfolio-composition.svg',compTitle(),'compLegend'));
$('priceSvgBtn').addEventListener('click',()=>downloadChartSvg('priceCanvas','portfolio-security-prices.svg',priceTitle(),'priceLegend'));

$('valueResetZoom').addEventListener('click',()=>{
  // The surface has no zoom to undo, but it has a camera to put back.
  if(surfaceOnBoard()){ Plotly.relayout('optSurface', {'scene.camera':OPT_CAMERA}); return; }
  if(valueChart) valueChart.resetZoom();
});
// What the sweep is read by is a view of it, so it redraws without a run.
$('optMetric').addEventListener('change',()=>{ if(!optResult) return; updateOptChart(); updateOptSummary(); if(report) report.sync(); if(persist) persist.schedule(); });
$('compResetZoom').addEventListener('click',()=>{ if(compChart) compChart.resetZoom(); });
$('valueCanvas').addEventListener('mouseleave',()=>{ $('valueHoverBox').textContent='Hover to inspect data points.'; });
$('compCanvas').addEventListener('mouseleave',()=>{ $('compHoverBox').textContent='Hover to inspect data points.'; });

$('showTopupsToggle').addEventListener('change',e=>{
  showTopups=e.target.checked;
  if(valueChart){
    // Only reveal a top-ups line when its portfolio's value line is also visible.
    valueDsPairs.forEach((pair,idx)=>{ if(pair) valueChart.setDatasetVisibility(pair.topup, showTopups && !hiddenPf.has(idx)); });
    valueChart.update();
    // ...and let the key gain or lose its dashed entry with the lines.
    const legendEl=$('valueLegend');
    if(legendEl){
      const note=legendEl.querySelector('.legend-note');
      if(showTopups && !note){
        const el=document.createElement('div');
        el.className='legend-item legend-note'; el.style.cursor='default';
        SharedLegend.attach(el, {color:cssVar('--muted'), width:1.5, dash:[6,4]}, 'Cumulative top-ups (per portfolio)');
        legendEl.appendChild(el);
      } else if(!showTopups && note){ note.remove(); }
    }
  }
});

/* ─── BASE CURRENCY ─── */
// Sets the base and everything that writes money in it. Converting prices is a
// new run, so the board goes out of date (the panel's listener sees the
// change); the old symbol's handle follows, for whatever still reads it.
function setBase(code){
  baseCurrency = DcaMoney.isBase(code) ? code : DEFAULT_BASE;
  currentCurrencySymbol = DcaMoney.prefix(baseCurrency);
  $('baseCurrency').value = baseCurrency;
  $('currencySymbol').value = DcaMoney.legacySymbol(baseCurrency);
  const pfx=$('topupAmountPrefix'); if(pfx) pfx.textContent=currentCurrencySymbol;
  // The Composition toggle names the base currency (Rp Value, £ Value), not a fixed $.
  const cv=document.querySelector('#compViewToggle [data-cv="dollar"]'); if(cv) cv.textContent=currentCurrencySymbol.trim()+' Value';
}
DcaMoney.fillBaseSelect($('baseCurrency'));
DcaMoney.fillAreaSelect($('inflationCountry'));
$('baseCurrency').addEventListener('change',e=>{
  setBase(e.target.value);
  syncOptUi();   // the gate's note names money in the new currency
  renderPoolChips();
  renderAssumptions();
});
// The currency a ticker is quoted in: the reader's pick, else what the price
// data says (newer Worker deployments), else its exchange suffix.
function quoteOf(tk){
  tk=String(tk||'').trim().toUpperCase();
  return quoteOverrides[tk] || DcaMoney.cleanQuote(priceCache[tk] && priceCache[tk].currency) || DcaMoney.inferQuote(tk);
}
function setQuoteOverride(tk, code){
  tk=String(tk||'').trim().toUpperCase();
  const q=DcaMoney.cleanQuote(code);
  delete quoteOverrides[tk];
  if(q && q!==quoteOf(tk)) quoteOverrides[tk]=q;
}

/* ─── ADJUST FOR INFLATION ───
   A way of reading the run, like the advanced metrics: nothing is simulated
   again, the board is redrawn in the first day's money. A sweep keeps only
   each run's figures, so it takes a fresh run to rank them the other way. */
function inflationAreaNow(){ return DcaMoney.areaFor(inflationArea, baseCurrency); }
async function ensureCpiNow(){
  if(!showReal) return true;
  const area=inflationAreaNow();
  try { await DcaMoney.ensureCpi(area); return true; }
  catch(e){ showWarning('Consumer prices for '+DcaMoney.areaName(area)+' could not be loaded, so figures stay in the money of each day.'); return false; }
}
async function redrawMoneyView(){
  if(optResult){ markStale(); renderAssumptions(); return; }
  if(!simRaw.length){ renderAssumptions(); return; }
  await ensureCpiNow();
  setResults(simRaw);
  updateValueChart(); updatePriceChart(); updateCompChart(); updateSummary(); updateTable();
}
$('adjustInflation').addEventListener('change',e=>{
  showReal=!!e.target.checked;
  if(persist) persist.schedule();
  redrawMoneyView();
});
$('inflationCountry').addEventListener('change',e=>{
  inflationArea = DcaMoney.isArea(e.target.value) ? e.target.value : 'auto';
  if(showReal) redrawMoneyView(); else renderAssumptions();
});

/* ─── SEED ─── */
$('randomSeed').addEventListener('input',e=>{ currentRandomSeed=sanitizeSeed(e.target.value); });
$('execTiming').addEventListener('change',e=>{ currentExecTiming=SharedTA.EXEC_MODES.includes(e.target.value)?e.target.value:DEFAULT_EXEC_TIMING; renderAssumptions(); });

/* ─── THEME ─── */
$('themeToggle').addEventListener('click',()=>{
  document.body.classList.toggle('light');
  $('themeToggle').textContent=document.body.classList.contains('light')?'🌙 Dark':'☀️ Light';
  if(simResults.length){ updateValueChart(); updatePriceChart(); updateCompChart(); updateSummary(); }
  renderAssetList(); renderPortfolioList();
});

/* ─── TABS ─── */
function switchTab(name){
  document.querySelectorAll('.ctrl-tab').forEach(b=>b.classList.toggle('active', b.dataset.tab===name));
  document.querySelectorAll('.ctrl-panel').forEach(p=>p.classList.remove('active'));
  const panel=$('tab-'+name); if(panel) panel.classList.add('active');
  updateBtnRow();
}
document.querySelectorAll('.ctrl-tab').forEach(btn=>{
  btn.addEventListener('click',()=>switchTab(btn.dataset.tab));
});

/* Sub-tabs (Assets / Top-Ups / Rebalancing) live inside the Portfolios tab */
function switchSubTab(name){
  document.querySelectorAll('.sub-tab').forEach(b=>b.classList.toggle('active', b.dataset.sub===name));
  document.querySelectorAll('.sub-panel').forEach(p=>p.classList.toggle('active', p.id==='sub-'+name));
  // The weight pie lives in a panel that is display:none until shown, so its
  // canvas has no size at creation time - resize it once the panel is visible.
  if(name==='rebal' && weightPieChart) weightPieChart.resize();
}
document.querySelectorAll('.sub-tab').forEach(btn=>{
  btn.addEventListener('click',()=>switchSubTab(btn.dataset.sub));
});

/* ─── SIMULATE ─── */
$('simBtn').addEventListener('click', runSimulation);

/* Every control in the sidebar feeds the engine, so any edit sends the results
   out of date - including the fields the asset and portfolio editors mint on
   the fly. The exceptions carry data-no-stale: they change how an existing run
   is READ (whose inflation it is shown after) or what it is CALLED, and are redrawn in
   place instead. Capture phase, so a field that stops its own event from
   bubbling is still counted. */
{
  const panel=document.querySelector('aside.controls');
  if(panel) ['input','change'].forEach(ev=>panel.addEventListener(ev, e=>{
    const t=e.target;
    if(!t || !t.matches || !t.matches('input,select,textarea')) return;
    if(t.closest('[data-no-stale]')) return;
    markStale();
  }, true));
  // Weekday chips, an asset added or removed, a portfolio copied: edits that are clicks.
  if(panel) panel.addEventListener('click', ()=>{ if(simResults.length) setTimeout(settleStale, 0); });
}
/* There is no Reset button. A Quick Start already clears the workspace and lays
   a worked comparison over it, which is a better place to land than an empty
   one, and the downloaded prices are cleared by Clear all on the Data tab — the
   two jobs the one button used to do, each where it belongs. Everything below
   is the first of those jobs: the settings and the view a comparison does not
   set itself, back to their defaults. The price cache and the simulated-asset
   pool are deliberately left alone, so switching examples costs no re-download
   and does not throw away assets the reader built by hand. */
function resetWorkspace(){
  portfolios=[]; portfolioIdCounter=0; activePortfolioId=null;
  simResults=[]; simRaw=[]; ranInputs=null; commonDates=[]; activeDetailId=null;
  optAbort=true; optVars=[]; optResult=null; optPick=[0,0]; optPickWanted=null; optAutoWanted=-1;
  closeOptModal(); $('optMetric').value='roi'; setBoardMode(); syncOptUi();
  markFresh();   // nothing on the board to be out of date
  setBase(DEFAULT_BASE);
  showReal=false; $('adjustInflation').checked=false;
  inflationArea='auto'; $('inflationCountry').value='auto';
  currentRandomSeed=DEFAULT_RANDOM_SEED; showTopups=true;
  compViewMode='dollar'; valueDsPairs=[]; hiddenPf.clear();
  showCandles=false; showBuyDates=false; showTechIndicators=false; priceHidden=new Set(); priceSeriesKey='';
  document.querySelectorAll('#compViewToggle .seg-btn').forEach(b=>b.classList.toggle('active', b.dataset.cv==='dollar'));
  if(valueChart){ valueChart.destroy(); valueChart=null; }
  if(compChart){ compChart.destroy(); compChart=null; }
  if(priceChart){ priceChart.destroy(); priceChart=null; }
  $('randomSeed').value=DEFAULT_RANDOM_SEED;
  $('execTiming').value=DEFAULT_EXEC_TIMING; currentExecTiming=DEFAULT_EXEC_TIMING;
  $('showTopupsToggle').checked=true;
  $('priceCandleToggle').checked=false; $('priceBuyDateToggle').checked=false; $('priceTechToggle').checked=false;
  $('priceTechToggleWrap').style.display='none';
  $('summaryGrid').innerHTML='';
  renderVerdict(); renderAssumptions();
  $('compHead').innerHTML='<tr><th>Date</th><th>Decided</th><th>Event</th><th>Cash</th><th>Deposited</th><th>Interest</th><th>Fees</th><th>Portfolio Value</th></tr>';
  $('compBody').innerHTML='<tr><td colspan="8" style="color:var(--muted);text-align:center;padding:20px">Add portfolios and run to see the breakdown.</td></tr>';
  $('valueLegend').innerHTML=''; $('compLegend').innerHTML=''; $('priceLegend').innerHTML='';
  $('detailPfSelect').innerHTML=''; $('pricePfSelect').innerHTML='';
  $('valueHoverBox').textContent='Configure portfolios and run to compare value over time.';
  $('compHoverBox').textContent='Cash and each asset stack up to total portfolio value.';
  $('priceHoverBox').textContent="Run a simulation to view the prices of this portfolio's assets.";
  const pcw=$('priceCanvasWrap'); if(pcw) pcw.classList.remove('has-osc');
  hideStatus($('assetFetchStatus')); hideStatus($('dateRangeStatus')); hideWarning();
  updateBtnRow(); hideStatus($('poolStatus')); setDataMode('real'); refreshAssetPoolSelect();
}

/* ─── QUICK START PRESETS ─── */
// One-click worked comparisons built from live-ticker assets. Each rebuilds the
// portfolio list, then runs the simulation so real Yahoo Finance prices are
// fetched (no simulated/custom data).
function qsAddPortfolio(name, colorIdx, assets, opts){
  const p = addPortfolio(name);
  p.colorSlot = colorIdx;
  activePortfolioId = p.id;
  assets.forEach(a=> addAsset({type:'ticker', ticker:a.ticker, name:a.name||a.ticker, weight:a.weight}));
  opts = opts || {};
  if(opts.topup!=null)     p.topup.amount       = opts.topup;
  if(opts.topupYearlyInc!=null) p.topup.yearlyIncrease = opts.topupYearlyInc;
  if(opts.topupPeriod)     p.topupSched.period   = opts.topupPeriod;
  if(opts.method)          p.rebal.method        = opts.method;
  if(opts.cwTiming)        p.rebal.cwTiming      = opts.cwTiming;
  if(opts.rebalPeriod)     p.rebalSched.period   = opts.rebalPeriod;
  return p;
}

const PORTFOLIO_QUICK_START = {
  // 80/20 vs 60/40 - growth vs conservative allocation, equity (DHHF.AX) vs cash (AAA.AX).
  'alloc'(){
    qsAddPortfolio('60/40 (DHHF/AAA)', 0,
      [{ticker:'DHHF.AX', name:'DHHF.AX - Equity', weight:60},{ticker:'AAA.AX', name:'AAA.AX - Cash', weight:40}],
      {topup:1000, topupPeriod:'monthly', method:'towards-weight'});
    qsAddPortfolio('80/20 (DHHF/AAA)', 1,
      [{ticker:'DHHF.AX', name:'DHHF.AX - Equity', weight:80},{ticker:'AAA.AX', name:'AAA.AX - Cash', weight:20}],
      {topup:1000, topupPeriod:'monthly', method:'towards-weight'});
  },
  // Rebalancing Monthly vs Quarterly - same 50:50 SPY/GOVT, different rebalance cadence.
  'rebal-freq'(){
    qsAddPortfolio('Rebalance Monthly', 0,
      [{ticker:'SPY', name:'SPY - Equity', weight:50},{ticker:'GOVT', name:'GOVT - Bonds', weight:50}],
      {topup:1000, topupPeriod:'monthly', method:'constant-weight', cwTiming:'schedule', rebalPeriod:'monthly'});
    qsAddPortfolio('Rebalance Quarterly', 1,
      [{ticker:'SPY', name:'SPY - Equity', weight:50},{ticker:'GOVT', name:'GOVT - Bonds', weight:50}],
      {topup:1000, topupPeriod:'monthly', method:'constant-weight', cwTiming:'schedule', rebalPeriod:'quarterly'});
  },
  // Rebalancing vs Constant Allocation - maintain SPY/GOVT 50:50 (constant weight)
  // vs always splitting each top-up 50:50 (constant allocation).
  'rebal-vs-alloc'(){
    qsAddPortfolio('Constant Weight (rebalanced)', 0,
      [{ticker:'SPY', name:'SPY - Equity', weight:50},{ticker:'GOVT', name:'GOVT - Bonds', weight:50}],
      {topup:1000, topupPeriod:'monthly', method:'constant-weight', cwTiming:'at-topup'});
    qsAddPortfolio('Constant Allocation (split 50:50)', 1,
      [{ticker:'SPY', name:'SPY - Equity', weight:50},{ticker:'GOVT', name:'GOVT - Bonds', weight:50}],
      {topup:1000, topupPeriod:'monthly', method:'constant-allocation'});
  },
};

// A Quick Start is counted in the currency its tickers trade in, so nothing
// is converted: the first ticker's own currency is the base.
function qsBase(){
  const firstTk=portfolios.flatMap(p=>p.assets).find(a=>a.type==='ticker' && a.ticker);
  setBase(DcaMoney.baseFromSymbol('', firstTk ? quoteOf(firstTk.ticker) : ''));
}
async function applyPortfolioQuickStart(key){
  const build = PORTFOLIO_QUICK_START[key];
  if(!build) return;
  // A clean workspace first, so an example never inherits the currency, seed or
  // chart view the last one was read under, then the comparison over the top.
  resetWorkspace();
  build();
  qsBase();
  activePortfolioId = portfolios.length ? portfolios[0].id : null;
  loadControlsFromActive(); renderPortfolioList(); renderPfSelectors();
  switchTab('portfolios');
  document.querySelectorAll('.quick-start-btn').forEach(b=>b.classList.toggle('active', b.dataset.preset===key));
  await runSimulation();
}

document.querySelectorAll('.quick-start-btn').forEach(btn=>{
  btn.addEventListener('click', async()=>{
    if(btn.disabled) return;
    const all=[...document.querySelectorAll('.quick-start-btn')];
    all.forEach(b=>b.disabled=true);
    try { await applyPortfolioQuickStart(btn.dataset.preset); }
    finally { all.forEach(b=>b.disabled=false); }
  });
});

/* ─── INIT ─── */
function setDefaultDates(){
  const end=new Date();
  const start=new Date(); start.setFullYear(start.getFullYear()-5);
  $('startDate').value=isoDate(start); $('endDate').value=isoDate(end);
}
function initDefaults(){
  // Seed the default simulated assets so they appear in the Assets dropdown.
  ensureSimEntry('Equities',10,18);
  ensureSimEntry('Bonds',4,6);
  // Two contrasting strategies to demonstrate the comparison.
  const a=addPortfolio('60/40 Balanced');
  activePortfolioId=a.id;
  addAsset({type:'custom', name:'Equities', returnPct:10, stdPct:18, weight:60});
  addAsset({type:'custom', name:'Bonds', returnPct:4, stdPct:6, weight:40});

  const b=addPortfolio('80/20 Growth');
  activePortfolioId=b.id;
  addAsset({type:'custom', name:'Equities', returnPct:10, stdPct:18, weight:80});
  addAsset({type:'custom', name:'Bonds', returnPct:4, stdPct:6, weight:20});
  b.rebal.method='constant-weight'; b.rebal.cwTiming='at-topup';

  activePortfolioId=a.id;
}

setDefaultDates();
loadPersistedCache();
loadPersistedSimPool();
updateRateInfo();
initDefaults();           // seeds the default simulated assets into the pool…
renderPoolChips();        // …so render the "Loaded assets" chips after seeding
refreshAssetPoolSelect();
loadControlsFromActive();
renderPortfolioList();
renderPfSelectors();
updateBtnRow();

/* ─── DOWNLOAD REPORT ──────────────────────────────────────────────────────────
   report.js writes the report from what this hands it at the click: the runs on
   the board as it is being read (the first day's money or each day's), each with
   its own settings, and for a sweep every tested value with its best, worst and
   own setting run again in full. */
function reportTicker(ticker){
  const tk=String(ticker||'').toUpperCase(), e=priceCache[tk]||{}, q=quoteOf(tk);
  return { ticker:tk, full:tickerName(tk)||'', quote:q, stooq:e.kind==='stock' && e.source==='stooq',
    converted:DcaMoney.needsConversion(q, baseCurrency), from:DcaMoney.quoteLabel(q) };
}
// p: the portfolio's settings as they ran; res: its result as it is read.
function reportRun(p, res){
  const rows=res.rows, last=rows[rows.length-1];
  return { name:p.name||'', color:()=>pfColor(res), days:rows, final:last.total, dep:last.cumTopup, m:computeMetrics(res),
    proxied:rows.openProxied, unfilled:rows.unfilled, set:{ topup:p.topup, topupSched:p.topupSched, rebal:p.rebal, rebalSched:p.rebalSched, rf:p.rf },
    rf:p.rf.mode==='ticker' ? reportTicker(p.rf.ticker) : null, missing:p.assets.filter(a=>!res.assets.some(b=>b.id===a.id)).map(a=>a.name),
    assets:res.assets.map(a=>{ const q=p.assets.find(b=>b.id===a.id)||a; return Object.assign({ id:a.id, weight:a.weight||0, trigger:a.trigger||makeDefaultTrigger(), px:a.px },
      q.type==='ticker' ? reportTicker(q.ticker) : { sim:q.name||'', ret:Number(q.returnPct)||0, std:Number(q.stdPct)||0 }); }) };
}
function reportData(){
  const first=simResults[0], real=!!first.real, area=inflationAreaNow(), cpi=(real && DcaMoney.cpiInfo(area))||{}, D=first.defl;
  const out={ symbol:currentCurrencySymbol, base:baseCurrency, baseName:DcaMoney.baseName(baseCurrency), exec:first.rows.exec||currentExecTiming, seed:currentRandomSeed,
    asked:[$('startDate').value, $('endDate').value], slot:slotColor, techDefaults:TRIGGER_TECH_DEFAULTS,
    real: real ? { area:DcaMoney.areaIn(area), src:cpi.src||'', last:cpi.last||'', note:cpi.note||'', rise:1/D[D.length-1]-1 } : null,
    fx:n=>(DcaMoney.fxInfo(n)||{}).note||'' };
  if(!optResult){
    out.runs=simResults.map(r=>reportRun(portfolios.find(p=>p.id===r.id), r));
    out.left=portfolios.filter(p=>!simResults.some(r=>r.id===p.id)).map(p=>p.name||'');
    return out;
  }
  const R=optResult, k=optMetricKey(), best=optBestIdx(R, k), worst=optWorstIdx(R, k);
  const full=vals=>{
    const v=vals ? optVariant(R.P0, R.A0, R.exec, R.vars, vals) : { p:R.P0, assets:R.A0, exec:R.exec }, rows=simulatePortfolio(v.p, v.assets, R.common, R.rfPx, v.exec);
    const res=moneyView({ id:R.pid, name:R.name, colorHex:R.colorHex, colorSlot:R.colorSlot, rows, rfPx:R.rfPx, rfRate:v.p.rf.mode==='ticker' ? 0 : (v.p.rf.rate||0), assets:v.assets });
    return Object.assign(reportRun(v.p, res), { vals:vals||R.baseVals });
  };
  out.left=[];
  out.runs=[full(null)];
  out.sweep={ metric:k, label:OPT_METRICS[k].label, kind:OPT_METRICS[k].kind, specs:R.specs, values:R.values, baseVals:R.baseVals, slack:R.vars.map(v=>v.slack),
    v:R.grid.map((_, i)=>optVal(R, i, k)), rows:R.grid.map(g=>g && g.m), baseV:R.base[k]!=null && isFinite(R.base[k]) ? R.base[k] : null, bestAt:best, worstAt:worst,
    best:full(optValsAt(R, best)), worst:full(optValsAt(R, worst)) };
  return out;
}
if(window.ToolReport && !(window.SharedShare && SharedShare.embedded)) report=ToolReport.attach({
  tool:'dcasimulator/portfolio', button:$('reportBtn'), files:['report-eq.js','../report-shared.js','report.js'],
  staleTitle:'The inputs changed. Run them again to report on them.',
  // Nothing to report on: no board, or no figure to rank a sweep by.
  state:()=>!simRaw.length || (optResult && optBestIdx(optResult, optMetricKey())<0) ? 'none' :
    $('simBtn').dataset.running==='1' ? 'busy' : stale ? 'stale' : 'ready',
  data:reportData
});

/* ── Mini cache ────────────────────────────────────────────────────────────
   Restore the user's last portfolios + global settings (same shape as the
   export/import config) so a returning user resumes where they left off;
   otherwise fall through to the seeded defaults and run. */
let restoredFromCache=false;
/* The breakdown table is the most specific thing on the page, so it opens
   closed behind its chevron; the CSV button exports it either way. */
if(window.SharedFold){
  const tableSub=$('compTable') && $('compTable').closest('.detail-subsection');
  if(tableSub) SharedFold.attach(tableSub, { key:'dcasimulator-portfolio', bodies:['#compUnitNote','.table-wrap'] });
}
renderAssumptions();

/* ── AI assistant links (SharedAgent in shared.js) ─────────────────────────
   #load&qs=<quick start>&<key>=<value>... opens the page set up by a chatbot.
   Like the single-asset page, this tool loads everything through importSettings
   from the settings blob the mini cache keeps in its extra, and that blob wins
   over the form fields it mirrors. So patch() writes the link's currency,
   seed, Trade at and dates into the blob's `global`, and the portfolio fields
   (topupAmount ... lookbackMonths, the Persist handles of the controls that show
   the active portfolio) into every portfolio in it.
   The portfolios are not fields. They arrive as compact keys, p1 to p6:
     p1=<TICKER>:<weight>,<TICKER>:<weight>,...[,<setting>=<value>...]
   Weights are % and must come with every ticker or none (then they split
   equally). A setting item, "name" or one of the portfolio fields, beats the
   same field given on its own, which beats the Quick Start or default it
   lands on. When p1.. are in the link they replace the Quick Start's
   portfolios. The link adds no request of its own: importSettings runs the
   simulation once, and its prices load through the Worker like any run (or come
   from the price cache). A ticker is accepted by the rule the embed's price
   restore uses (SharedYF.restoreCache): letters, digits and . ^ = _ -, up to 24,
   in capitals. agent-notes.md documents all of it. */
const AGENT_MAX_PORTFOLIOS = 6, AGENT_MAX_ASSETS = 10;     // the palette has six slots
const AGENT_TICKER_RE = /^[A-Z0-9.^=_-]{1,24}$/;
const AGENT_GLOBALS = ['baseCurrency','currencySymbol','adjustInflation','inflationCountry','randomSeed','execTiming'];
const agentObj = (p, k)=>(p[k] && typeof p[k]==='object') ? p[k] : (p[k] = {});
// The portfolio fields a link may set: the control that shows it, its range or its choices, and where it lives in a portfolio.
const AGENT_PF = {
  topupAmount:    { num:[0, 100000000000, 2], set:(p, v)=>{ agentObj(p,'topup').amount = v; } },
  topupYearlyInc: { num:[0, 100, 2],          set:(p, v)=>{ agentObj(p,'topup').yearlyIncrease = v; } },
  topupPeriod:    { sel:'topupPeriod',        set:(p, v)=>{ agentObj(p,'topupSched').period = v; } },
  rfRate:         { num:[0, 30, 2],           set:(p, v)=>{ const r = agentObj(p,'rf'); r.rate = v; r.mode = 'rate'; } },
  rebalMethod:    { radio:'rebalMethod',      set:(p, v)=>{ agentObj(p,'rebal').method = v; } },
  cwTiming:       { radio:'cwTiming',         set:(p, v)=>{ agentObj(p,'rebal').cwTiming = v; } },
  rebalPeriod:    { sel:'rebalPeriod',        set:(p, v)=>{ agentObj(p,'rebalSched').period = v; } },
  buyFee:         { num:[0, 10, 2],           set:(p, v)=>{ agentObj(p,'rebal').buyFee = v; } },
  sellFee:        { num:[0, 10, 2],           set:(p, v)=>{ agentObj(p,'rebal').sellFee = v; } },
  lookbackMonths: { sel:'lookbackMonths',     set:(p, v)=>{ agentObj(p,'rebal').lookbackMonths = parseInt(v, 10) || 6; } }
};
const agentSet = { qs:'', portfolios:{}, quote:null };
function agentChoices(f){
  if(f.radio) return Array.from(document.querySelectorAll('input[type=radio][name="'+f.radio+'"]')).map(r=>{
    const s = r.closest('label') && r.closest('label').querySelector('strong');
    return { value:r.value, label:s ? s.textContent.trim() : r.value };
  });
  return Array.from($(f.sel).options).map(o=>({ value:o.value, label:o.textContent.trim() }));
}
// One portfolio field from text: { v } or { err }.
function agentPfValue(key, text, api, who){
  const f = AGENT_PF[key], t = String(text==null?'':text).trim(), tag = key+' ('+who+')';
  if(f.num){
    const n = api.number(t);
    if(!isFinite(n)) return { err: tag+' "'+t.slice(0,30)+'" is not a number' };
    const v = Math.min(f.num[1], Math.max(f.num[0], n));
    if(v !== n) api.clamp(tag, String(n), String(v));
    return { v: +v.toFixed(f.num[2]) };
  }
  const opts = agentChoices(f), low = t.toLowerCase();
  const hit = opts.find(o=>o.value===t) || opts.find(o=>o.value.toLowerCase()===low) || opts.find(o=>o.label.toLowerCase()===low);
  return hit ? { v: hit.value } : { err: tag+' "'+t.slice(0,30)+'" is not one of '+opts.map(o=>o.value).join(', ') };
}
function agentDate(text){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text==null?'':text).trim());
  if(!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2]-1, +m[3]));
  return d.getUTCFullYear()===+m[1] && d.getUTCMonth()===+m[2]-1 && d.getUTCDate()===+m[3] ? m[0] : null;
}
function agentPreset(key){
  const low = String(key).toLowerCase();
  const hit = Object.keys(PORTFOLIO_QUICK_START).find(k=>k.toLowerCase()===low);
  if(!hit) return false;
  // The Quick Start button's own steps, without its run: the link runs once, in importSettings.
  resetWorkspace();
  PORTFOLIO_QUICK_START[hit]();
  qsBase();
  activePortfolioId = portfolios.length ? portfolios[0].id : null;
  loadControlsFromActive(); renderPortfolioList(); renderPfSelectors();
  agentSet.qs = hit;
  const b = document.querySelector('.quick-start-btn[data-preset="'+hit+'"]');
  return (b && (b.textContent||'').replace(/\s+/g,' ').trim()) || hit;
}
function agentPortfolioKey(n){
  const tag = 'p'+n;
  return function(raw, extra, api){
    const assets = [], set = {}, seen = {}, bad = [];
    let name = '', over = 0, weighted = 0, blank = 0;
    api.items(raw).forEach(parts=>{
      const first = String(parts[0]||'').trim(), eq = first.indexOf('='), k = eq > 0 ? first.slice(0, eq).trim() : '';
      if(parts.length===1 && (k==='name' || AGENT_PF[k])){
        const text = first.slice(eq+1);
        if(k==='name'){
          const v = text.replace(/[\u0000-\u001f\u007f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,40);
          if(v) name = v; else api.error(tag+': name is blank');
        } else {
          const r = agentPfValue(k, text, api, tag);
          if(r.err) api.error(r.err); else set[k] = r.v;
        }
        return;
      }
      const tk = first.toUpperCase();
      if(!AGENT_TICKER_RE.test(tk)){ bad.push(first.slice(0,24) || '(blank)'); return; }
      if(seen[tk]){ api.error(tag+': '+tk+' is listed twice, the first weight is used'); return; }
      if(assets.length >= AGENT_MAX_ASSETS){ over++; return; }
      let w = null;
      if(parts.length > 1 && String(parts[1]).trim() !== ''){
        const x = api.number(parts[1]);
        if(!isFinite(x)){ api.error(tag+' '+tk+': weight "'+String(parts[1]).slice(0,20)+'" is not a number'); return; }
        w = Math.min(100, Math.max(0, +x.toFixed(2)));
        if(w !== x) api.clamp(tag+' '+tk+' weight', String(x), String(w));
        weighted++;
      } else blank++;
      seen[tk] = 1;
      assets.push({ ticker:tk, weight:w });
    });
    if(bad.length) api.error(tag+': '+bad.join(', ')+' not valid (letters, digits and . ^ = _ - only, up to 24)');
    if(over) api.error(tag+': only the first '+AGENT_MAX_ASSETS+' tickers were used');
    if(!assets.length) return false;
    if(weighted && blank){ api.error(tag+': give every ticker a weight, or none of them'); return false; }
    if(!weighted){
      // No weights: an equal split that adds to 100.
      const each = Math.floor(10000 / assets.length) / 100;
      assets.forEach((a, i)=>{ a.weight = i < assets.length-1 ? each : +(100 - each * (assets.length-1)).toFixed(2); });
    }
    agentSet.portfolios[n] = { name, assets, set };
    return { value: assets.map(a=>a.ticker+' '+a.weight+'%').join(', ') };
  };
}
// A portfolio as importSettings reads it; normalizeLoadedPortfolio fills in the rest.
function agentBuild(item, n){
  return {
    name: item.name || item.assets.map(a=>a.ticker+' '+a.weight).join(' / '),
    assets: item.assets.map(a=>({ type:'ticker', ticker:a.ticker, name:a.ticker, weight:a.weight }))
  };
}
function agentPatch(extra, api){
  const g = extra.global && typeof extra.global==='object' ? extra.global : (extra.global = {});
  AGENT_GLOBALS.forEach(k=>{
    if(!api.applied(k)) return;
    g[k] = api.field(k);
  });
  ['startDate','endDate'].forEach(k=>{
    if(!api.given(k)) return;
    const v = String(api.field(k)==null ? '' : api.field(k)).trim(), ok = agentDate(v);
    if(ok) g[k] = ok; else if(v) api.error(k+' "'+v.slice(0,20)+'" is not a date (use YYYY-MM-DD)');
  });
  let pfs = Array.isArray(extra.portfolios) ? extra.portfolios : [];
  const listed = Object.keys(agentSet.portfolios).map(Number).sort((a, b)=>a-b);
  if(listed.length){
    pfs = listed.map(n=>agentBuild(agentSet.portfolios[n], n));
    extra.activePortfolioId = null;   // importSettings opens the first
  }
  // The portfolio fields named on their own go on every portfolio; each portfolio's own settings come last.
  Object.keys(AGENT_PF).forEach(k=>{
    if(!api.applied(k)) return;
    const v = AGENT_PF[k].num ? api.number(api.field(k)) : api.field(k);
    if(v === undefined || v === '' || (typeof v==='number' && !isFinite(v))) return;
    pfs.forEach(p=>AGENT_PF[k].set(p, v));
  });
  listed.forEach((n, i)=>{ const own = agentSet.portfolios[n].set; Object.keys(own).forEach(k=>AGENT_PF[k].set(pfs[i], own[k])); });
  extra.portfolios = pfs;
  // The money: a base the link names wins (AGENT_GLOBALS copied it); else the
  // old symbol it names, which readMoneySettings maps to a base; else, with
  // portfolios of its own, their first ticker's currency, as a Quick Start does.
  if(!api.given('baseCurrency')){
    if(api.given('currencySymbol')) delete g.baseCurrency;
    else if(agentSet.qs || listed.length){ delete g.baseCurrency; g.currencySymbol=''; }
  }
  if(agentSet.quote) g.quoteCurrency=Object.assign({}, g.quoteCurrency||{}, agentSet.quote);
  // A Quick Start was laid down on the page itself, so the blob already holds it; this makes it
  // differ, so the loader loads it (through importSettings, which runs the simulation once).
  if(agentSet.qs) extra.fromLink = true;
}
function agentDescribe(key){
  if(key==='quoteCurrency') return { label:'Ticker currency', el:$('baseCurrency') };
  return /^p[1-6]$/.test(key) ? { label:'Portfolio '+key.slice(1), el:$('portfolioTabs') } : null;
}
// quoteCurrency=VUSA.L:GBP,HSBA.L:GBp: the currency a ticker trades in, where
// its exchange suffix would read it wrong (the Loaded assets list's picker).
function agentQuote(raw, extra, api){
  const out={}, shown=[];
  api.items(raw).forEach(parts=>{
    const tk=String(parts[0]||'').trim().toUpperCase(), q=DcaMoney.cleanQuote(parts[1]);
    if(!AGENT_TICKER_RE.test(tk) || !q){ api.error('quoteCurrency "'+String(parts.join(':')).slice(0,40)+'" is not TICKER:CODE'); return; }
    out[tk]=q; shown.push(tk+' '+q);
  });
  if(!shown.length) return false;
  agentSet.quote=out;
  return { value: shown.join(', ') };
}
if(window.SharedAgent){
  const compact = { quoteCurrency: agentQuote };
  for(let n = 1; n <= AGENT_MAX_PORTFOLIOS; n++) compact['p'+n] = agentPortfolioKey(n);
  SharedAgent.register({ tool:'dcasimulator-portfolio', preset:agentPreset, compact, patch:agentPatch, describe:agentDescribe });
}
/* The Quick Starts as the docs print them (_ref/agent-lib.mjs, pfQuickStarts): each one's portfolios,
   read after laying the Quick Start on the page with the button's own steps (no run). The docs'
   page is left changed and closed by the caller. */
window.PF_QS = {
  keys: Object.keys(PORTFOLIO_QUICK_START),
  read: key=>{
    resetWorkspace();
    PORTFOLIO_QUICK_START[key]();
    return portfolios.map(p=>({
      name: p.name, assets: p.assets.map(a=>[a.ticker, a.weight]),
      fields: { topupAmount:p.topup.amount, topupYearlyInc:p.topup.yearlyIncrease||0, topupPeriod:p.topupSched.period, rfRate:p.rf.rate,
        rebalMethod:p.rebal.method, cwTiming:p.rebal.cwTiming, rebalPeriod:p.rebalSched.period, buyFee:p.rebal.buyFee, sellFee:p.rebal.sellFee }
    }));
  }
};

persist = Persist.init('dcasimulator-portfolio', {
  onRestore: function(){ /* importSettings() already rebuilt + ran */ },
  extra: {
    // The cache holds the settings without the file's timestamp, so saving twice saves the same bytes
    // (an AI link keeps the cache it replaces as it was, and Undo gives it back).
    save: function(){ const o=buildSettingsObj(); delete o.savedAt; return o; },
    restore: function(e){ if(e && e.app==='dca-portfolio'){ try { importSettings(e); restoredFromCache=true; } catch(_){ restoredFromCache=false; } } }
  }
});
if(!restoredFromCache) runSimulation();

})();
