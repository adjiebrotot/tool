// What _ref/report-check.mjs needs to know about the Rent vs Own Sensitivity report. The facts are read from the
// page's own series (window.__RVOS), not from the report's code. Exchange rates are answered here.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { grp } from './_lib.mjs';
const KEEP = (process.argv.find(a => a.startsWith('--keep=')) || '').slice(7);
const FEED = { result: 'success', time_last_update_unix: Date.UTC(2026, 9, 10) / 1000, rates: { USD: 1, AUD: 1.5, IDR: 16500, SGD: 1.3, EUR: 0.9, GBP: 0.78, JPY: 150 } };

// The table typed as a reader types it: so many columns, then each column's and the shared figures.
const table = (name, o) => ({ code: `(async () => { window.__run = ${JSON.stringify(name)}; const o = ${JSON.stringify(o)}, pause = () => new Promise(r => setTimeout(r, 120)), all = s => document.querySelectorAll(s), one = s => document.querySelector(s);
  const put = async (e, v) => { e.focus(); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.blur(); await pause(); };
  if (o.multi) { const t = one('#fxModeToggle'); t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); await pause(); }
  if (o.columns) { while (all('.scen-name-input').length > o.columns) { one('.rmv-scen[data-si="1"]').click(); await pause(); } while (all('.scen-name-input').length < o.columns) { one('#addScenBtn').click(); await pause(); } }
  for (const [mode, v] of Object.entries(o.modes || {})) { one('.mode-seg[data-mode-key="' + mode + '"] [data-val="' + v + '"]').click(); await pause(); }
  for (const [k, v] of Object.entries(o.shared || {})) await put(one('.shared-input[data-key="' + k + '"]'), v);
  for (const [i, c] of Object.entries(o.cols || {})) {
    if (c.name) await put(one('.scen-name-input[data-si="' + i + '"]'), c.name);
    if (c.currency) await put(one('.cur-select[data-si="' + i + '"]'), c.currency);
    for (const [k, v] of Object.entries(c)) if (k !== 'name' && k !== 'currency') await put(one('.param-input[data-si="' + i + '"][data-key="' + k + '"], .param-select[data-si="' + i + '"][data-key="' + k + '"]'), v);
  }
  if (o.path) await put(one('.fxpath-select'), o.path);
  for (const [cur, v] of Object.entries(o.trend || {})) await put(one('.fx-trend-input[data-cur="' + cur + '"]'), v);
  await new Promise(r => setTimeout(r, 1500)); window.scrollTo({ top: 0, behavior: 'instant' });   // an unfilled advert's slot closes late and would move the page
  })()` });

// Quick Start homes picked from the bolt over each column, then a figure of one typed over where `then` says so.
const homes = (name, list, then) => ({ code: `(async () => { window.__run = ${JSON.stringify(name)}; const pause = () => new Promise(r => setTimeout(r, 300)), list = ${JSON.stringify(list)};
  for (let i = 0; i < list.length; i++) { document.querySelector('.scen-preset[data-si="' + i + '"]').click(); await pause(); const o = document.querySelector('.combo-opt[data-sid="' + list[i] + '"]'); o.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); o.click(); await pause(); }
  const then = ${JSON.stringify(then || null)}; if (then) { const e = document.querySelector(then[0]); e.focus(); e.value = then[1]; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.blur(); await pause(); }
  await new Promise(r => setTimeout(r, 1500)); window.scrollTo({ top: 0, behavior: 'instant' }); })()` });

export default {
  tool: 'rentvsownhouse/sensitivity',
  net: async page => { await page.route('**/open.er-api.com/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(FEED) })); },
  ready: () => !!(window.__RVOS && window.Chart && window.__RVOS.plan() && document.querySelector('tr.out-own td.scen-td')),
  before: () => { localStorage.setItem('rvos-tour-v3-seen', '1'); },
  run: null,
  cites: { 'as opened, a tie': 0, 'two Quick Start homes': ['RBA'], 'two Quick Start homes, a rate changed': ['REIWA', 'RBA|duty|fee increase'], 'two Quick Start homes, a price changed': ['Morley', 'East Perth'], 'several currencies': ['IAS 21'] },
  engine: /browser|chart\.js|javascript|\bclick|slider|on screen|engine\.js/i,
  move: { id: 'fxModeToggle', to: true },
  runs: {
    ...Object.fromEntries([['two Quick Start homes', null], ['two Quick Start homes, a rate changed', ['.param-input[data-si="0"][data-key="mortgageRate"], .shared-input[data-key="mortgageRate"]', '7.77']], ['two Quick Start homes, a price changed', ['.param-input[data-si="0"][data-key="propertyPrice"]', '701000']]]
      .map(([name, then]) => [name, homes(name, ['perth/apt-2br', 'perth/house-2br'], then)])),
    'as opened, a tie': table('as opened, a tie', {}),
    'one scenario': table('one scenario', { columns: 1 }),
    'two homes': table('two homes', { cols: { 0: { name: 'Apartment', propertyPrice: '600000', houseGrowth: '3' }, 1: { name: 'House', propertyPrice: '900000', houseGrowth: '6' } } }),
    'renting leads': table('renting leads', { columns: 3, shared: { riskFreeRate: '9' }, cols: { 0: { houseGrowth: '1' }, 1: { houseGrowth: '2' }, 2: { houseGrowth: '1', rentAmount: '2000' } } }),
    'eight scenarios': table('eight scenarios', { columns: 8, cols: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(i => [i, { name: 'Growth ' + i + ' per cent', houseGrowth: String(i) }])) }),
    'long name': table('long name', { cols: { 0: { name: 'A three bedroom townhouse with a garden near the station' }, 1: { name: 'Studio', propertyPrice: '450000', rentAmount: '1800', setupCost: '15000' } }, shared: { horizon: '10' } }),
    'several currencies': table('several currencies', { multi: true, columns: 3, cols: { 1: { name: 'Jakarta', currency: 'IDR', propertyPrice: '2000000000', setupCost: '150000000', rentAmount: '8000000', ownOngoingCost: '20000000', rentOngoingCost: '3000000' }, 2: { name: 'Berlin', currency: 'EUR', propertyPrice: '500000', rentAmount: '1500' } } }),
    'currencies on a trend': table('currencies on a trend', { multi: true, columns: 2, path: 'trend', trend: { SGD: '-3' }, cols: { 1: { name: 'Singapore', currency: 'SGD', propertyPrice: '1200000', rentAmount: '4000' } } }),
    'detailed loan and set money': table('detailed loan and set money', { modes: { mortgageMode: 'detailed', ownCostsMode: 'detailed', rentCostsMode: 'detailed' }, shared: { monthlyBudget: '9000', monthlyBudgetIncrease: '2', initialCash: '1500000', horizon: '35' }, cols: { 0: { name: 'Paid slowly' }, 1: { name: 'Interest only', mortgageType: 'io', mortgageTerm: '10' } } }),
    'one runs out': table('one runs out', { columns: 3, shared: { monthlyBudget: '5000' }, cols: { 2: { name: 'Mansion', propertyPrice: '2000000' } } }),
    'cash and loan': table('cash and loan', { cols: { 0: { name: 'Paid in cash', downPaymentPct: '100' }, 1: { name: 'Borrowed', downPaymentPct: '10' } } })
  },
  take: () => {
    const s = window.__RVOS.state(), p = window.__RVOS.plan(), r = a => a.map(v => v === undefined ? null : Math.round(v));
    return { run: window.__run, H: p.H, multi: s.fx.on, base: s.fx.base, ic: p.ic, symbol: document.getElementById('currencySelect').value,
             cols: s.scenarios.map((c, i) => ({ name: c.name, own: r(window.__RVOS.series(i, 'ownNetEquity')), rent: r(window.__RVOS.series(i, 'rentNetEquity')), costOwn: r(window.__RVOS.series(i, 'ownAccumCost')), costRent: r(window.__RVOS.series(i, 'rentAccumCost')) })),
             exact: s.scenarios.map((c, i) => [window.__RVOS.series(i, 'ownNetEquity').at(-1), window.__RVOS.series(i, 'rentNetEquity').at(-1)]) };
  },
  facts: d => {
    if (KEEP) { mkdirSync(KEEP, { recursive: true }); writeFileSync(join(KEEP, String(d.run).replace(/\W+/g, '-') + '.result.json'), JSON.stringify(d)); }
    const out = [], cur = d.multi ? d.base + ' ' : d.symbol, full = v => (v <= -0.5 ? '−' : '') + cur + grp(Math.abs(Math.round(v)));
    const live = d.cols.map((c, i) => ({ ...c, v: d.exact[i] })).filter(c => c.own.length);
    out.push([1, 'the years', d.H + ' years']);
    for (const [k, who] of [['costOwn', 'owning'], ['costRent', 'renting']]) { const v = live.map(c => c[k].at(-1)); out.push([5, 'the least and most ' + who + ' has cost', full(Math.min(...v))], [5, 'the most ' + who + ' has cost', full(Math.max(...v))]); }
    const wide = Math.max(...live[0].own.map((_, y) => Math.max(...live.map(c => c.own[y])) - Math.min(...live.map(c => c.own[y]))));
    if (wide > 2) out.push([5, 'how far apart the owning lines get, to the dollar or one off', new RegExp([wide - 1, wide, wide + 1].map(v => full(v).replace('$', '\\$')).join('|'))]);
    out.push([1, 'the number of scenarios', live.length === 1 ? 'one scenario' : /\w+ scenarios/]);
    const wins = live.filter(c => c.v[0] - c.v[1] > 0.5).length;
    if (live.length > 1) out.push([5, 'how many end with owning ahead', wins + ' of ' + live.length]);
    out.push([1, 'who ends ahead', wins === live.length ? /Owning ends ahead/i : wins ? /ahead/ : /Renting ends ahead|level/]);
    return out;
  }
};
